import { useEffect, useRef, useState } from "react";
import {
  useBeforeUnload,
  useBlocker,
  useNavigate,
  useSearchParams,
} from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Paperclip, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/shared/Modal";
import { documentText, fromLines } from "@/components/shared/richText";
import { LabRichEditor } from "@/features/article-lab/LabRichEditor";
import {
  hasInlineUpload,
  inlineImageIds,
  resolveInlineUpload,
  type InlineUpload,
} from "@/features/article-lab/storage-document";
import {
  normalizeEditorFiles,
  useAttachmentUploads,
} from "@/features/authoring/attachment-uploads";
import { useWorkspace } from "@/features/authoring/workspace";
import { QuestionTag } from "./QuestionMeta";
import { BackToQuestions } from "./Questions";
import { createQuestion, discardUpload, QuestionError } from "./question-api";

type ReadyFile = { id: string; name: string; size: number; inline: boolean };

export function CreateQuestionPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const client = useQueryClient();
  const [title, setTitle] = useState("");
  const [doc, setDoc] = useState(() => fromLines([]));
  const [files, setFiles] = useState<ReadyFile[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const pending = useRef(new Map<string, string>());
  const attempt = useRef({ body: "", id: "" });
  const sending = useRef(false);
  const posted = useRef(false);
  const uploads = useAttachmentUploads("question", (file) => {
    const key = pending.current.get(file.key);
    pending.current.delete(file.key);
    if (key) setDoc((current) => resolveInlineUpload(current, key, file));
    setFiles((current) => [...current, { ...file, inline: Boolean(key) }]);
  });
  const inline = inlineImageIds(doc);
  const selected = files.filter((f) => !f.inline || inline.has(f.id));
  const dirty = Boolean(
    title || documentText(doc) || files.length || uploads.items.length,
  );
  const blocker = useBlocker(() => dirty && !posted.current);
  useBeforeUnload((event) => {
    if (dirty && !posted.current) event.preventDefault();
  });
  useEffect(() => {
    useWorkspace.getState().setDirty(dirty);
    return () => useWorkspace.getState().setDirty(false);
  }, [dirty]);

  function add(input: File[], blocks?: InlineUpload[]) {
    const bytes = [
      ...selected,
      ...uploads.items.map((i) => i.file),
      ...input,
    ].reduce((sum, f) => sum + f.size, 0);
    if (
      selected.length + uploads.items.length + input.length > 20 ||
      bytes > 100 * 1024 * 1024
    ) {
      setError(
        "Mỗi câu hỏi được đính kèm tối đa 20 tệp với tổng dung lượng 100 MiB.",
      );
      if (blocks)
        setDoc((current) =>
          blocks.reduce((d, b) => resolveInlineUpload(d, b.uploadKey), current),
        );
      return;
    }
    setError("");
    const keys = uploads.add(normalizeEditorFiles(input), "description");
    blocks?.forEach((b, i) => pending.current.set(keys[i], b.uploadKey));
  }

  function discard(id: string) {
    void discardUpload(id).catch(() =>
      setError(
        "Đã bỏ tệp khỏi câu hỏi nhưng chưa xóa được bản tạm trong kho riêng tư.",
      ),
    );
  }

  function remove(key: string, id?: string) {
    const block = pending.current.get(key);
    if (block) setDoc((current) => resolveInlineUpload(current, block));
    pending.current.delete(key);
    uploads.remove(key);
    if (id) discard(id);
  }

  function cleanup(all: boolean) {
    files
      .filter((f) => all || !selected.includes(f))
      .forEach((f) => discard(f.id));
    if (all) uploads.items.forEach((i) => remove(i.key, i.attachmentId));
  }

  async function submit() {
    if (sending.current) return;
    if (!title.trim()) return setError("Hãy nhập tiêu đề câu hỏi.");
    if (!documentText(doc).trim())
      return setError("Hãy nhập nội dung câu hỏi.");
    if (uploads.items.length || hasInlineUpload(doc))
      return setError("Hãy chờ tải xong hoặc bỏ tệp chưa sẵn sàng.");
    if ([...inline].some((id) => !selected.some((f) => f.id === id)))
      return setError(
        "Hãy bỏ ảnh hoặc tệp đã sao chép và tải lại từ thiết bị.",
      );
    const payload = {
      title: title.trim(),
      contentDoc: doc,
      attachmentIds: selected.map((f) => f.id),
    };
    const body = JSON.stringify(payload);
    if (attempt.current.body !== body)
      attempt.current = { body, id: crypto.randomUUID() };
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const question = await createQuestion({
        ...payload,
        requestId: attempt.current.id,
      });
      posted.current = true;
      cleanup(false);
      void client.invalidateQueries({ queryKey: ["questions"] });
      navigate(
        { pathname: "/questions/" + question.code, search: params.toString() },
        { replace: true },
      );
    } catch (e) {
      setError(
        e instanceof QuestionError
          ? e.message
          : "Chưa nhận được xác nhận. Hãy thử đăng lại với nội dung hiện tại.",
      );
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="qa stack">
      <BackToQuestions />
      <fieldset className="panel stack editor-fields" disabled={busy}>
        <div className="qa-row">
          <h1>Tạo câu hỏi</h1>
          <QuestionTag />
        </div>
        <p className="muted">
          Sau khi đăng, mọi nhân viên đã đăng nhập đều có thể đọc câu hỏi và tệp
          đính kèm.
        </p>
        <span>
          Tiêu đề <span style={{ color: "red" }}>*</span>
        </span>
        <Input
          required
          maxLength={300}
          value={title}
          placeholder="Bạn muốn hỏi điều gì?"
          onChange={(e) => {
            setTitle(e.target.value);
            setError("");
          }}
        />
        <div
          className="stack compact"
          role="group"
          aria-label="Nội dung câu hỏi"
        >
          <span><strong>Nội dung</strong> <span style={{ color: "red" }}>*</span></span>
          <LabRichEditor
            disabled={busy}
            value={doc}
            onChange={(value) => {
              setDoc(value);
              setError("");
            }}
            onUploadImages={(items) =>
              add(
                items.map((i) => i.file),
                items,
              )
            }
          />
        </div>
        <div className="stack compact">
          <input
            hidden
            ref={picker}
            aria-label="Chọn tệp đính kèm"
            type="file"
            multiple
            accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp"
            onChange={(e) => {
              add(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />
          <Button
            className="qa-attach"
            variant="outline"
            onClick={() => picker.current?.click()}
          >
            <Paperclip size={16} />
            Đính kèm tệp
          </Button>
          <p className="muted">
            PDF, DOCX, TXT, JPG, PNG hoặc WebP - Tối đa 20 MiB mỗi tệp
          </p>
          {uploads.items.map((item) => (
            <div className="qa-row upload-row" key={item.key}>
              <span>
                {item.file.name}{" "}
                <span role="status">{item.message || "Đang xử lý…"}</span>
              </span>
              {(item.state === "error" || item.state === "processing") && (
                <Button
                  variant="outline"
                  onClick={() => uploads.retry(item.key)}
                >
                  {item.attachmentId ? "Kiểm tra lại" : "Thử lại"}
                </Button>
              )}
              <Button
                variant="ghost"
                onClick={() => remove(item.key, item.attachmentId)}
              >
                Bỏ tệp
              </Button>
            </div>
          ))}
          {selected
            .filter((f) => !f.inline)
            .map((f) => (
              <div className="qa-row upload-row" key={f.id}>
                <span>{f.name}</span>
                <Button
                  variant="ghost"
                  aria-label={"Bỏ " + f.name}
                  onClick={() => {
                    setFiles((list) => list.filter((x) => x.id !== f.id));
                    discard(f.id);
                  }}
                >
                  <X size={16} />
                </Button>
              </div>
            ))}
        </div>
        {error && (
          <p role="alert" className="field-error">
            {error}
          </p>
        )}
        <div className="qa-actions">
          <Button
            variant="outline"
            onClick={() =>
              navigate({ pathname: "/questions", search: params.toString() })
            }
          >
            Hủy
          </Button>
          <Button
            onClick={() => void submit()}
            disabled={uploads.items.length > 0 || busy}
          >
            {busy ? "Đang đăng…" : "Đăng câu hỏi"}
          </Button>
        </div>
      </fieldset>
      {blocker.state === "blocked" && (
        <Modal
          title="Rời trang tạo câu hỏi?"
          busy={busy}
          onClose={() => blocker.reset()}
        >
          <p>Nội dung chưa đăng sẽ bị mất.</p>
          <div className="qa-actions">
            <Button
              disabled={busy}
              variant="outline"
              onClick={() => blocker.reset()}
            >
              Tiếp tục viết
            </Button>
            <Button
              disabled={busy}
              onClick={() => {
                cleanup(true);
                blocker.proceed();
              }}
            >
              Rời trang
            </Button>
          </div>
        </Modal>
      )}
    </section>
  );
}
