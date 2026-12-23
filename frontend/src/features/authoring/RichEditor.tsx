import { useEffect, useState } from 'react'
import { Mark, mergeAttributes } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Bold, Italic, Underline, List, ListOrdered, Undo2, Redo2, Link as LinkIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SelectField } from '@/components/shared/SelectField'
import { safeLink, type RichDocument } from '@/components/shared/richText'

const TextSize = Mark.create({
  name: 'textSize',
  addAttributes() {
    return { size: { default: 'normal', parseHTML: (element) => element.getAttribute('data-size') } }
  },
  parseHTML() { return [{ tag: 'span[data-size]' }] },
  renderHTML({ HTMLAttributes }) {
    const size = ['small', 'large'].includes(HTMLAttributes.size) ? HTMLAttributes.size : 'normal'
    return ['span', mergeAttributes({ 'data-size': size, class: 'rich-size-' + size }), 0]
  },
})
const extensions = [StarterKit.configure({
  heading: { levels: [2, 3] }, blockquote: false, codeBlock: false, horizontalRule: false,
  link: { openOnClick: false, autolink: false, linkOnPaste: false, isAllowedUri: (url) => Boolean(safeLink(url)) },
}), TextSize]

export function RichEditor({ label, value, onChange, disabled, error }: {
  label: string; value: RichDocument; onChange: (value: RichDocument) => void; disabled?: boolean; error?: string
}) {
  const [link, setLink] = useState('')
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkError, setLinkError] = useState('')
  const [, refresh] = useState(0)
  const editor = useEditor({
    extensions, content: value, immediatelyRender: true, editable: !disabled,
    editorProps: { attributes: { role: 'textbox', 'aria-label': label, 'aria-multiline': 'true' } },
    onUpdate: ({ editor }) => onChange(editor.getJSON()),
    onTransaction: () => refresh((count) => count + 1),
  })
  const state = editor ? {
    bold: editor.isActive('bold'), italic: editor.isActive('italic'), underline: editor.isActive('underline'),
    bullet: editor.isActive('bulletList'), ordered: editor.isActive('orderedList'),
    heading: editor.isActive('heading', { level: 2 }) ? '2' : editor.isActive('heading', { level: 3 }) ? '3' : 'p',
    size: editor.getAttributes('textSize').size || 'normal',
    undo: editor.can().undo(), redo: editor.can().redo(),
  } : null
  useEffect(() => { editor?.setEditable(!disabled, false) }, [editor, disabled])
  useEffect(() => { editor?.view.dom.setAttribute('aria-invalid',String(Boolean(error))) },[editor,error])
  useEffect(() => {
    if (editor && JSON.stringify(editor.getJSON()) !== JSON.stringify(value)) {
      editor.commands.setContent(value, { emitUpdate: false })
    }
  }, [editor, value])
  if (!editor || !state) return <div className="rich-editor" />
  const tool = (name: string, active: boolean, action: () => void, icon: React.ReactNode, unavailable = false) =>
    <Button type="button" variant="ghost" title={name} aria-label={name + ' - ' + label} aria-pressed={active}
      disabled={disabled || unavailable} onMouseDown={(event) => event.preventDefault()} onClick={action}>{icon}</Button>
  return <div className={'rich-editor' + (error ? ' rich-invalid' : '')}>
    <div className="rich-toolbar" role="toolbar" aria-label={'Định dạng - ' + label}>
      {tool('In đậm', state.bold, () => { editor.chain().focus().toggleBold().run() }, <Bold size={17} />)}
      {tool('In nghiêng', state.italic, () => { editor.chain().focus().toggleItalic().run() }, <Italic size={17} />)}
      {tool('Gạch chân', state.underline, () => { editor.chain().focus().toggleUnderline().run() }, <Underline size={17} />)}
      <SelectField aria-label={'Kiểu đoạn - ' + label} className="rich-select-trigger" value={state.heading} disabled={disabled} onValueChange={level => {
        if (level === 'p') editor.chain().focus().setParagraph().run()
        else editor.chain().focus().toggleHeading({ level: level === '2' ? 2 : 3 }).run()
      }} options={[{ value: 'p', label: 'Đoạn thường' }, { value: '2', label: 'Tiêu đề mục' }, { value: '3', label: 'Tiêu đề phụ' }]} />
      <SelectField aria-label={'Kích cỡ chữ - ' + label} className="rich-select-trigger" value={state.size} disabled={disabled} onValueChange={size => {
        const chain = editor.chain().focus()
        if (size === 'normal') chain.unsetMark('textSize').run()
        else chain.setMark('textSize', { size }).run()
      }} options={[{ value: 'small', label: 'Nhỏ' }, { value: 'normal', label: 'Bình thường' }, { value: 'large', label: 'Lớn' }]} />
      {tool('Danh sách dấu đầu dòng', state.bullet, () => { editor.chain().focus().toggleBulletList().run() }, <List size={17} />)}
      {tool('Danh sách bước', state.ordered, () => { editor.chain().focus().toggleOrderedList().run() }, <ListOrdered size={17} />)}
      {tool('Chèn liên kết', linkOpen, () => { setLinkOpen(!linkOpen); setLinkError('') }, <LinkIcon size={17} />)}
      {tool('Hoàn tác', false, () => { editor.chain().focus().undo().run() }, <Undo2 size={17} />, !state.undo)}
      {tool('Làm lại', false, () => { editor.chain().focus().redo().run() }, <Redo2 size={17} />, !state.redo)}
    </div>
    {linkOpen && <div className="rich-link">
      <input className="input" aria-label="Địa chỉ liên kết" placeholder="https://" value={link} onChange={(event) => setLink(event.target.value)} />
      <Button type="button" variant="outline" onClick={() => {
        const href = safeLink(link.trim())
        if (!href) { setLinkError('Nhập liên kết http, https hoặc mailto hợp lệ.'); return }
        editor.chain().focus().extendMarkRange('link').setLink({ href }).run()
        setLinkOpen(false); setLink(''); setLinkError('')
      }}>Áp dụng</Button>
      <Button type="button" variant="ghost" onClick={() => { editor.chain().focus().unsetLink().run(); setLinkOpen(false) }}>Gỡ liên kết</Button>
      <Button type="button" variant="ghost" onClick={() => setLinkOpen(false)}>Hủy</Button>
      {linkError && <p className="field-error" role="alert">{linkError}</p>}
    </div>}
    <EditorContent editor={editor} />
  </div>
}
