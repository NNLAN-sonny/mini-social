using System.Diagnostics;
using System.IO.Compression;
using System.Text;
using System.Xml;
using System.Xml.Linq;
using Npgsql;

namespace MiniSocial.Api.Articles;

internal sealed class LocalAttachmentWorker(AttachmentStorage store,IWebHostEnvironment host,IConfiguration config,
    ILogger<LocalAttachmentWorker> log) : BackgroundService
{
    internal static readonly Dictionary<string,string> Types = new(StringComparer.OrdinalIgnoreCase)
    {
        [".txt"]="text/plain",[".log"]="text/plain",[".csv"]="text/csv",[".pdf"]="application/pdf",
        [".png"]="image/png",[".jpg"]="image/jpeg",[".jpeg"]="image/jpeg",[".webp"]="image/webp",
        [".docx"]="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        [".xlsx"]="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    };

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        var nextSweep = DateTime.UtcNow;
        while (!ct.IsCancellationRequested)
        {
            try
            {
                await using var db = await store.Open(ct);
                if (DateTime.UtcNow >= nextSweep)
                {
                    await RemoveOrphans(db,ct);
                    nextSweep = DateTime.UtcNow.AddHours(1);
                }
                if (await ProcessOne(db,ct)) continue;
            }
            catch (Exception error) when (!ct.IsCancellationRequested)
            {
                log.LogWarning("Attachment worker will retry after {Error}",error.GetType().Name);
            }
            await Task.Delay(1000,ct);
        }
    }

    private async Task RemoveOrphans(NpgsqlConnection db,CancellationToken ct)
    {
        if (!Directory.Exists(store.Root)) return;
        foreach (var file in Directory.EnumerateFiles(store.Root))
        {
            var key=Path.GetFileName(file);
            if (!Guid.TryParseExact(key,"N",out _) || File.GetLastWriteTimeUtc(file)>DateTime.UtcNow.AddHours(-24)) continue;
            using var query=AttachmentStorage.Command(db,"SELECT EXISTS(SELECT FROM mini_social.attachments WHERE storage_key=@key)",("key",key));
            if (await query.ExecuteScalarAsync(ct) is false) File.Delete(file);
        }
    }

    private async Task<bool> ProcessOne(NpgsqlConnection db,CancellationToken ct)
    {
        await using var tx = await db.BeginTransactionAsync(ct);
        using var pick = AttachmentStorage.Command(db,"""
            SELECT id,storage_key,original_name,status,row_version,created_at < now()-interval '24 hours'
            FROM mini_social.attachments f WHERE status='deleting' OR
              (status IN ('ready','pending','failed','rejected') AND created_at < now()-interval '24 hours'
               AND NOT EXISTS(SELECT FROM mini_social.revision_attachment_refs r WHERE r.attachment_id=f.id))
              OR (status='pending' AND @scan)
            ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1
            """,("scan",!config.GetValue<bool>("Attachments:PauseScanner")));
        await using var row = await pick.ExecuteReaderAsync(ct);
        if (!await row.ReadAsync(ct)) return false;
        var id=row.GetGuid(0);
        var key=row.GetString(1);
        var ext=Path.GetExtension(row.GetString(2)).ToLowerInvariant();
        var status=row.GetString(3);
        var attempts=row.GetInt64(4);
        var expired=row.GetBoolean(5);
        await row.CloseAsync();
        var path=store.PathFor(key);
        if (status=="deleting" || expired)
        {
            using var refs = AttachmentStorage.Command(db,"SELECT EXISTS(SELECT FROM mini_social.revision_attachment_refs WHERE attachment_id=@id)",("id",id));
            if ((bool)(await refs.ExecuteScalarAsync(ct))!) return false;
            if (status=="deleting")
            {
                File.Delete(path);
                File.Delete(path+".png");
                status="deleted";
            }
            else status="deleting";
        }
        else
        {
            try
            {
                if (config.GetValue<bool>("Attachments:ScannerUnavailable")) throw new IOException();
                status=await Valid(path,ext,ct)?"ready":"rejected";
            }
            catch (Exception e) when (e is IOException or System.ComponentModel.Win32Exception)
            {
                status=attempts>=3?"failed":"pending";
            }
        }
        using var update=AttachmentStorage.Command(db,"""
            UPDATE mini_social.attachments SET status=@state,row_version=row_version+1,
              ready_at=CASE WHEN @state='ready' THEN now() END,
              thumbnail_key=CASE WHEN @thumb AND @state='ready' THEN storage_key||'.png' END,
              scan_result_code=CASE @state WHEN 'rejected' THEN 'invalid_content' WHEN 'failed' THEN 'scanner_unavailable' END
            WHERE id=@id
            """,("state",status),("id",id),("thumb",Types.TryGetValue(ext,out var mime)&&mime.StartsWith("image/")));
        await update.ExecuteNonQueryAsync(ct);
        await tx.CommitAsync(ct);
        return status!="pending";
    }

    private async Task<bool> Valid(string path,string ext,CancellationToken ct)
    {
        if (ext is ".jpg" or ".jpeg" or ".png" or ".webp")
        {
            var info=new ProcessStartInfo("python"){UseShellExecute=false,CreateNoWindow=true};
            info.ArgumentList.Add(Path.Combine(host.ContentRootPath,"Articles","scan_image.py"));
            info.ArgumentList.Add(path);
            info.ArgumentList.Add(path+".png");
            info.ArgumentList.Add(ext==".png"?"PNG":ext==".webp"?"WEBP":"JPEG");
            using var proc=Process.Start(info)!;
            await proc.WaitForExitAsync(ct);
            if (proc.ExitCode is not (0 or 2)) throw new IOException();
            return proc.ExitCode==0;
        }
        var bytes=await File.ReadAllBytesAsync(path,ct);
        if (ext==".pdf") return bytes.AsSpan().StartsWith("%PDF-"u8) && bytes.AsSpan(Math.Max(0,bytes.Length-1024)).IndexOf("%%EOF"u8)>=0;
        if (ext is ".docx" or ".xlsx")
        {
            try
            {
                using var zip=new ZipArchive(new MemoryStream(bytes));
                var word=ext==".docx";
                var part=word?"word/document.xml":"xl/workbook.xml";
                if (zip.Entries.Count>4096 || zip.Entries.Any(entry=>entry.FullName.EndsWith("vbaProject.bin",StringComparison.OrdinalIgnoreCase))) return false;
                var contentTypes=ReadPart(zip,"[Content_Types].xml");
                var document=ReadPart(zip,part);
                var expected=word?"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml";
                return document?.Name.LocalName==(word?"document":"workbook") &&
                    contentTypes?.Elements().Any(x=>(string?)x.Attribute("PartName")=="/"+part && (string?)x.Attribute("ContentType")==expected)==true;
            }
            catch (Exception e) when(e is InvalidDataException or XmlException) { return false; }
        }
        try { return !new UTF8Encoding(false,true).GetString(bytes).Contains('\0'); }
        catch (DecoderFallbackException) { return false; }
    }
    private static XElement? ReadPart(ZipArchive zip,string name)
    {
        var part=zip.GetEntry(name);
        if (part is null || part.Length>32*1024*1024) return null;
        using var stream=part.Open();
        using var reader=XmlReader.Create(stream,new XmlReaderSettings {
            DtdProcessing=DtdProcessing.Prohibit, XmlResolver=null, MaxCharactersInDocument=32*1024*1024
        });
        return XDocument.Load(reader).Root;
    }
}
