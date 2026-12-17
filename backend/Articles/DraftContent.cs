using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace MiniSocial.Api.Articles;

internal static class DraftContent
{
    private static readonly string[] Blocks = ["paragraph", "heading", "bulletList", "orderedList"];
    private static readonly string[] Inline = ["text", "hardBreak"];

    internal static bool TryExtract(JsonElement doc, out string text)
    {
        text = "";
        if (doc.ValueKind != JsonValueKind.Object || Encoding.UTF8.GetByteCount(doc.GetRawText()) > 200 * 1024
            || !Validate(doc, ["doc"], 0))
        {
            return false;
        }
        text = PlainText(doc);
        return true;
    }

    private static bool Validate(JsonElement node, string[] allowed, int depth)
    {
        if (depth > 24 || node.ValueKind != JsonValueKind.Object
            || !node.TryGetProperty("type", out var element) || element.ValueKind != JsonValueKind.String)
        {
            return false;
        }
        var type = element.GetString()!;
        if (!allowed.Contains(type) || !Only(node, "type", "attrs", "content", "marks", "text")
            || !NodeAttributes(type, node))
        {
            return false;
        }
        if (node.TryGetProperty("marks", out var marks) && ((type is not ("text" or "hardBreak"))
            || marks.ValueKind != JsonValueKind.Array || !marks.EnumerateArray().All(ValidMark)))
        {
            return false;
        }
        if (type == "text")
        {
            return !node.TryGetProperty("content", out _)
                && node.TryGetProperty("text", out var value) && value.ValueKind == JsonValueKind.String
                && value.GetString() is { Length: > 0 } s && !s.Contains('\0');
        }
        if (node.TryGetProperty("text", out _)) return false;
        if (!node.TryGetProperty("content", out var children)) return type is "paragraph" or "heading" or "hardBreak";
        if (children.ValueKind != JsonValueKind.Array || type == "hardBreak") return false;
        var allowedChildren = type switch
        {
            "paragraph" or "heading" => Inline,
            "bulletList" or "orderedList" => ["listItem"],
            "doc" or "listItem" => Blocks,
            _ => []
        };
        var requiresChildren = type is "doc" or "listItem" or "bulletList" or "orderedList";
        if (requiresChildren && children.GetArrayLength() == 0) return false;
        if (type == "listItem" && !Validate(children[0], ["paragraph"], depth + 1)) return false;
        return children.EnumerateArray().All(child => Validate(child, allowedChildren, depth + 1));
    }

    private static bool NodeAttributes(string type, JsonElement node)
    {
        if (!node.TryGetProperty("attrs", out var attrs)) return type != "heading";
        if (attrs.ValueKind != JsonValueKind.Object) return false;
        return type switch
        {
            "heading" => Only(attrs, "level") && attrs.TryGetProperty("level", out var level)
                && Integer(level, 2, 3),
            "orderedList" => Only(attrs, "start", "type")
                && (!attrs.TryGetProperty("start", out var start) || Integer(start, 1, int.MaxValue))
                && (!attrs.TryGetProperty("type", out var marker) || marker.ValueKind == JsonValueKind.Null
                    || marker.ValueKind == JsonValueKind.String && marker.GetString() is "1" or "a" or "A" or "i" or "I"),
            _ => Only(attrs)
        };
    }

    private static bool ValidMark(JsonElement mark)
    {
        if (mark.ValueKind != JsonValueKind.Object || !Only(mark, "type", "attrs")
            || !mark.TryGetProperty("type", out var element) || element.ValueKind != JsonValueKind.String)
        {
            return false;
        }
        var type = element.GetString();
        var hasAttrs = mark.TryGetProperty("attrs", out var attrs);
        if (hasAttrs && attrs.ValueKind != JsonValueKind.Object) return false;
        return type switch
        {
            "bold" or "italic" or "underline" or "strike" or "code" => !hasAttrs || Only(attrs),
            "textSize" => hasAttrs && Only(attrs, "size") && attrs.TryGetProperty("size", out var size)
                && size.ValueKind == JsonValueKind.String && size.GetString() is "normal" or "small" or "large",
            "link" => hasAttrs && Only(attrs, "href", "target", "rel", "class", "title")
                && attrs.TryGetProperty("href", out var href) && SafeLink(href)
                && OptionalString(attrs, "target", "_blank", "_self")
                && OptionalString(attrs, "rel", "noopener noreferrer", "noreferrer noopener", "noopener", "noreferrer")
                && OptionalString(attrs, "class")
                && (!attrs.TryGetProperty("title", out var title) || title.ValueKind == JsonValueKind.Null
                    || title.ValueKind == JsonValueKind.String && title.GetString() is { Length: <= 200 } s && !s.Contains('\0')),
            _ => false
        };
    }

    private static bool SafeLink(JsonElement property)
    {
        if (property.ValueKind != JsonValueKind.String || property.GetString() is not { Length: > 0 and <= 2048 } text
            || text != text.Trim() || text.Any(character => char.IsControl(character) || character == '\\')
            || !Uri.TryCreate(text, UriKind.Absolute, out var url))
        {
            return false;
        }
        return url.Scheme switch
        {
            "http" or "https" => Regex.IsMatch(text, "^https?://", RegexOptions.IgnoreCase) && url.Host.Length > 0,
            "mailto" => text.Length > "mailto:".Length && !Regex.IsMatch(text, "%0[dDaA]"),
            _ => false
        };
    }

    private static bool OptionalString(JsonElement attrs, string name, params string[] values) =>
        !attrs.TryGetProperty(name, out var value) || value.ValueKind == JsonValueKind.Null
        || value.ValueKind == JsonValueKind.String && values.Contains(value.GetString());

    private static bool Integer(JsonElement value, int min, int max) =>
        value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var number) && number >= min && number <= max;

    private static bool Only(JsonElement item, params string[] names) =>
        item.EnumerateObject().All(property => names.Contains(property.Name));

    private static string PlainText(JsonElement node)
    {
        var type = node.GetProperty("type").GetString();
        if (type == "text") return node.GetProperty("text").GetString()!;
        if (type == "hardBreak") return "\n";
        return node.TryGetProperty("content", out var children)
            ? string.Join(type is "paragraph" or "heading" ? "" : "\n", children.EnumerateArray().Select(PlainText))
            : "";
    }
}
