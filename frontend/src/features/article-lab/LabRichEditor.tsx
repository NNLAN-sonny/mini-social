import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Mark, Node, mergeAttributes, type Editor } from '@tiptap/core'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Placeholder } from '@tiptap/extensions'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Bold, Code2, Heading2, ImagePlus, Italic, Link2, List, ListChecks, ListOrdered, Palette, Quote, Redo2, Strikethrough, Underline, Undo2 } from 'lucide-react'
import { safeLink, type RichDocument } from '@/components/shared/richText'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectField } from '@/components/shared/SelectField'
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select'

const sizes = ['normal', 'small', 'large', 'extra-large'] as const
const families = ['sans', 'serif', 'mono'] as const
const colors = ['default', 'red', 'green', 'amber', 'purple'] as const
type StyleKey = 'size' | 'family' | 'color'
type LabStyle = Record<StyleKey, string>
const defaults: LabStyle = { size: 'normal', family: 'sans', color: 'default' }
const allowed: Record<StyleKey, readonly string[]> = { size: sizes, family: families, color: colors }

const LabStyleMark = Mark.create({
  name: 'labStyle',
  addAttributes() {
    return Object.fromEntries((Object.keys(defaults) as StyleKey[]).map(key => [key, {
      default: defaults[key],
      parseHTML: (element: HTMLElement) => {
        const value = element.getAttribute('data-lab-' + key)
        return value && allowed[key].includes(value) ? value : defaults[key]
      },
    }]))
  },
  parseHTML() { return [{ tag: 'span[data-lab-style]' }] },
  renderHTML({ HTMLAttributes }) {
    const style = Object.fromEntries((Object.keys(defaults) as StyleKey[]).map(key => [key,
      allowed[key].includes(HTMLAttributes[key]) ? HTMLAttributes[key] : defaults[key],
    ])) as LabStyle
    return ['span', mergeAttributes({
      'data-lab-style': '',
      'data-lab-size': style.size,
      'data-lab-family': style.family,
      'data-lab-color': style.color,
      class: `lab-size-${style.size} lab-family-${style.family} lab-color-${style.color}`,
    }), 0]
  },
})

const LabImage = Node.create({
  name: 'labImage', group: 'block', atom: true, draggable: true,
  addAttributes() {
    return {
      src: { default: '', parseHTML: element => element.getAttribute('src') },
      alt: { default: '', parseHTML: element => element.getAttribute('alt') },
    }
  },
  parseHTML() { return [{ tag: 'img[data-lab-image]' }] },
  renderHTML({ HTMLAttributes }) { return ['img', mergeAttributes(HTMLAttributes, { 'data-lab-image': '' })] },
})

const maxInlineImageSize = 20 * 1024 * 1024
function readImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

const extensions = [
  StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false, autolink: false, linkOnPaste: false, isAllowedUri: url => Boolean(safeLink(url)) } }),
  TaskList,
  TaskItem.configure({ nested: true }),
  Placeholder.configure({ placeholder: 'Bắt đầu viết nội dung...', includeChildren: true }),
  LabStyleMark,
  LabImage,
]

export function LabRichEditor({ value, onChange }: { value: RichDocument; onChange: (value: RichDocument) => void }) {
  const selection = useRef<{ from: number; to: number } | null>(null)
  const [, refresh] = useState(0)
  const [linkOpen, setLinkOpen] = useState(false)
  const [link, setLink] = useState('')
  const [linkError, setLinkError] = useState('')
  const [imageError, setImageError] = useState('')
  const imageInput = useRef<HTMLInputElement>(null)
  const editorRef = useRef<Editor | null>(null)
  const insertImages = async (files: File[], position?: number) => {
    if (!files.length) return
    if (files.some(file => !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > maxInlineImageSize)) {
      setImageError('Chỉ hỗ trợ ảnh PNG, JPEG, WebP hoặc GIF, tối đa 20 MB mỗi ảnh.')
      return
    }
    setImageError('')
    try {
      const images = await Promise.all(files.map(async file => ({ type: 'labImage', attrs: { src: await readImage(file), alt: file.name || 'Ảnh trong bài viết' } })))
      const current = editorRef.current
      if (current && !current.isDestroyed) current.chain().focus().insertContentAt(position ?? current.state.selection.from, images).run()
    } catch {
      setImageError('Không đọc được ảnh. Vui lòng chọn hoặc dán lại.')
    }
  }
  const editor = useEditor({
    extensions,
    content: value,
    immediatelyRender: true,
    editorProps: {
      attributes: { role: 'textbox', 'aria-label': 'Nội dung', 'aria-multiline': 'true' },
      handlePaste: (view, event) => {
        const images = Array.from(event.clipboardData?.files ?? []).filter(file => file.type.startsWith('image/'))
        if (!images.length) return false
        void insertImages(images, view.state.selection.from)
        return true
      },
      handleDrop: (view, event) => {
        const images = Array.from(event.dataTransfer?.files ?? []).filter(file => file.type.startsWith('image/'))
        if (!images.length) return false
        void insertImages(images, view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ?? view.state.selection.from)
        return true
      },
    },
    onUpdate: ({ editor: current }) => onChange(current.getJSON()),
    onTransaction: () => refresh(count => count + 1),
  })
  editorRef.current = editor

  useEffect(() => {
    if (editor && JSON.stringify(editor.getJSON()) !== JSON.stringify(value)) editor.commands.setContent(value, { emitUpdate: false })
  }, [editor, value])

  function tool(label: string, active: boolean, action: () => void, icon: ReactNode, disabled = false, shortcut?: string) {
    return <Button type="button" variant="ghost" title={shortcut ? `${label} (${shortcut})` : label} aria-label={label} aria-keyshortcuts={shortcut} aria-pressed={active} disabled={!editor || disabled}
      onPointerDown={event => {
        if (event.pointerType === 'mouse') event.preventDefault()
        if (editor) selection.current = { from: editor.state.selection.from, to: editor.state.selection.to }
      }} onClick={action}>{icon}</Button>
  }

  const currentStyle = { ...defaults, ...editor?.getAttributes('labStyle') } as LabStyle
  function setStyle(key: StyleKey, value: string) {
    if (!editor || !allowed[key].includes(value)) return
    const next = { ...defaults, ...editor.getAttributes('labStyle'), [key]: value } as LabStyle
    const chain = editor.chain().focus(undefined, { scrollIntoView: false })
    if (selection.current) chain.setTextSelection(selection.current)
    if (Object.keys(defaults).every(item => next[item as StyleKey] === defaults[item as StyleKey])) chain.unsetMark('labStyle').run()
    else chain.setMark('labStyle', next).run()
    selection.current = null
  }

  function styleSelect(key: StyleKey, label: string, options: { value: string; label: string }[]) {
    return <div className="lab-rich-style-select" onPointerDownCapture={() => {
      if (editor) selection.current = { from: editor.state.selection.from, to: editor.state.selection.to }
    }}>
      <SelectField aria-label={label} value={currentStyle[key]} options={options} onValueChange={value => setStyle(key, value)} />
    </div>
  }

  function colorSelect(options: { value: string; label: string }[]) {
    return <div className="lab-rich-icon-select" onPointerDownCapture={() => {
      if (editor) selection.current = { from: editor.state.selection.from, to: editor.state.selection.to }
    }}>
      <Select value={currentStyle.color} onValueChange={value => setStyle('color', value)}>
        <SelectTrigger aria-label="Màu chữ" title={'Màu chữ: ' + (options.find(option => option.value === currentStyle.color)?.label ?? '')} size="sm" className="lab-rich-icon-trigger">
          <span className={'lab-rich-color-icon lab-color-' + currentStyle.color}><Palette size={18} /><span className="lab-rich-color-bar" /></span>
        </SelectTrigger>
        <SelectContent className="lab-rich-icon-menu">
          {options.map(option => <SelectItem key={option.value} value={option.value} textValue={option.label}>
            <span className="lab-rich-color-option"><span className={'lab-rich-color-swatch lab-color-' + option.value} aria-hidden="true" /><span className="sr-only">{option.label}</span></span>
          </SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  }

  return <div className="lab-rich-editor">
    <div className="lab-rich-toolbar" role="toolbar" aria-label="Định dạng nội dung">
      {tool('In đậm', !!editor?.isActive('bold'), () => editor?.chain().focus().toggleBold().run(), <Bold size={17} />, false, 'Control+B')}
      {tool('In nghiêng', !!editor?.isActive('italic'), () => editor?.chain().focus().toggleItalic().run(), <Italic size={17} />, false, 'Control+I')}
      {tool('Gạch chân', !!editor?.isActive('underline'), () => editor?.chain().focus().toggleUnderline().run(), <Underline size={17} />, false, 'Control+U')}
      {tool('Gạch ngang', !!editor?.isActive('strike'), () => editor?.chain().focus().toggleStrike().run(), <Strikethrough size={17} />)}
      <span className="lab-rich-divider" aria-hidden="true" />
      {styleSelect('size', 'Cỡ chữ', [
        { value: 'normal', label: 'Cỡ thường' }, { value: 'small', label: 'Nhỏ' },
        { value: 'large', label: 'Lớn' }, { value: 'extra-large', label: 'Rất lớn' },
      ])}
      {colorSelect([
        { value: 'default', label: 'Mặc định' }, { value: 'red', label: 'Đỏ' },
        { value: 'green', label: 'Xanh lá' }, { value: 'amber', label: 'Vàng đậm' }, { value: 'purple', label: 'Tím' },
      ])}
      <span className="lab-rich-divider" aria-hidden="true" />
      {tool('Tiêu đề cấp 2', !!editor?.isActive('heading', { level: 2 }), () => editor?.chain().focus().toggleHeading({ level: 2 }).run(), <Heading2 size={17} />)}
      {tool('Danh sách dấu đầu dòng', !!editor?.isActive('bulletList'), () => editor?.chain().focus().toggleBulletList().run(), <List size={17} />)}
      {tool('Danh sách đánh số', !!editor?.isActive('orderedList'), () => editor?.chain().focus().toggleOrderedList().run(), <ListOrdered size={17} />)}
      {tool('Danh sách checklist', !!editor?.isActive('taskList'), () => editor?.chain().focus().toggleTaskList().run(), <ListChecks size={17} />)}
      {tool('Trích dẫn', !!editor?.isActive('blockquote'), () => editor?.chain().focus().toggleBlockquote().run(), <Quote size={17} />)}
      {tool('Khối mã', !!editor?.isActive('codeBlock'), () => editor?.chain().focus().toggleCodeBlock().run(), <Code2 size={17} />)}
      <span className="lab-rich-divider" aria-hidden="true" />
      {tool('Chèn liên kết', linkOpen, () => { setLinkOpen(open => !open); setLinkError('') }, <Link2 size={17} />)}
      {tool('Chèn ảnh trong nội dung', false, () => imageInput.current?.click(), <ImagePlus size={17} />)}
      <div className="lab-rich-history">
        {tool('Hoàn tác', false, () => editor?.chain().focus().undo().run(), <Undo2 size={17} />, !editor?.can().undo())}
        {tool('Làm lại', false, () => editor?.chain().focus().redo().run(), <Redo2 size={17} />, !editor?.can().redo())}
      </div>
    </div>
    {linkOpen && <div className="lab-rich-link">
      <Input aria-label="Địa chỉ liên kết" value={link} onChange={event => setLink(event.target.value)} />
      <Button type="button" variant="outline" onClick={() => {
        const href = safeLink(link.trim())
        if (!href) { setLinkError('Nhập liên kết http, https hoặc mailto hợp lệ.'); return }
        const chain = editor?.chain().focus(undefined, { scrollIntoView: false })
        if (selection.current) chain?.setTextSelection(selection.current)
        chain?.extendMarkRange('link').setLink({ href }).run()
        selection.current = null
        setLink(''); setLinkOpen(false); setLinkError('')
      }}>Áp dụng</Button>
      <Button type="button" variant="ghost" onClick={() => {
        const chain = editor?.chain().focus(undefined, { scrollIntoView: false })
        if (selection.current) chain?.setTextSelection(selection.current)
        chain?.unsetLink().run(); selection.current = null; setLinkOpen(false)
      }}>Gỡ liên kết</Button>
      {linkError && <p role="alert" className="field-error">{linkError}</p>}
    </div>}
    <input ref={imageInput} hidden type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple aria-label="Chọn ảnh chèn vào nội dung" onChange={event => {
      void insertImages(Array.from(event.currentTarget.files ?? []))
      event.currentTarget.value = ''
    }} />
    {imageError && <p role="alert" className="field-error lab-rich-image-error">{imageError}</p>}
    <EditorContent editor={editor} className="lab-rich-page" />
  </div>
}

export function LabRichPreview({ value }: { value: RichDocument }) {
  const editor = useEditor({ extensions, content: value, editable: false, immediatelyRender: true })
  return <EditorContent editor={editor} className="lab-rich-preview" />
}
