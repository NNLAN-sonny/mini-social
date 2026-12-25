import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Extension, Mark, Node, mergeAttributes, type Editor } from '@tiptap/core'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Placeholder } from '@tiptap/extensions'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Popover as PopoverPrimitive } from 'radix-ui'
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Code2, Heading1, Heading2, Heading3, ImagePlus, Italic, Link2, List, ListChecks, ListOrdered, Palette, Quote, Redo2, Strikethrough, Underline, Undo2, Wrench, AlertCircle, Type } from 'lucide-react'
import { safeLink, type RichDocument } from '@/components/shared/richText'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select'

const sizes = ['normal', 'small', 'large', 'extra-large'] as const
type Size = typeof sizes[number]
const sizeLabels = ['Nhỏ', 'Thường', 'Lớn', 'Rất lớn'] as const
const sizeSteps = ['small', 'normal', 'large', 'extra-large'] as const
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

const alignments = ['left', 'center', 'right', 'justify'] as const
type Alignment = typeof alignments[number]
const LabAlignment = Extension.create({
  name: 'labAlignment',
  addGlobalAttributes() {
    return [{
      types: ['paragraph', 'heading'],
      attributes: {
        textAlign: {
          default: 'left',
          parseHTML: element => {
            const value = element.getAttribute('data-lab-align') ?? element.style.textAlign
            return alignments.includes(value as Alignment) ? value : 'left'
          },
          renderHTML: attributes => ({ 'data-lab-align': alignments.includes(attributes.textAlign as Alignment) ? attributes.textAlign : 'left' }),
        },
      },
    }]
  },
})

const maxInlineImageSize = 20 * 1024 * 1024
type SlashCommand = { label: string; keywords: string; icon: ReactNode; run: (editor: Editor) => void }
type SlashMenu = { from: number; to: number; query: string; x: number; y: number }
const slashCommands: SlashCommand[] = [
  { label: 'Mô tả lỗi', keywords: 'mo ta loi error symptom', icon: <AlertCircle size={17} />, run: editor => editor.chain().focus().insertContent([{ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Mô tả lỗi' }] }, { type: 'paragraph' }]).run() },
  { label: 'Phương án xử lý', keywords: 'phuong an xu ly solution fix', icon: <Wrench size={17} />, run: editor => editor.chain().focus().insertContent([{ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Phương án xử lý' }] }, { type: 'paragraph' }]).run() },
  { label: 'Văn bản', keywords: 'van ban text paragraph', icon: <Type size={17} />, run: editor => editor.chain().focus().setParagraph().run() },
  ...([1, 2, 3] as const).map(level => ({ label: `Tiêu đề H${level}`, keywords: `tieu de h${level} heading ${level}`, icon: <span className="lab-slash-heading">H{level}</span>, run: (editor: Editor) => editor.chain().focus().setHeading({ level }).run() })),
  { label: 'Danh sách dấu đầu dòng', keywords: 'danh sach bullet list', icon: <List size={17} />, run: editor => editor.chain().focus().toggleBulletList().run() },
  { label: 'Danh sách đánh số', keywords: 'danh sach numbered list', icon: <ListOrdered size={17} />, run: editor => editor.chain().focus().toggleOrderedList().run() },
  { label: 'Checklist', keywords: 'checklist todo task', icon: <ListChecks size={17} />, run: editor => editor.chain().focus().toggleTaskList().run() },
  { label: 'Trích dẫn', keywords: 'trich dan quote', icon: <Quote size={17} />, run: editor => editor.chain().focus().toggleBlockquote().run() },
  { label: 'Khối mã', keywords: 'khoi ma code', icon: <Code2 size={17} />, run: editor => editor.chain().focus().toggleCodeBlock().run() },
  { label: 'Ảnh', keywords: 'anh image picture', icon: <ImagePlus size={17} />, run: () => {} },
]
const normalizeCommand = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase()
const matchingCommands = (query: string) => slashCommands.filter(command => normalizeCommand(`${command.label} ${command.keywords}`).includes(normalizeCommand(query)))
function readImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

const extensions = [
  StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false, autolink: false, linkOnPaste: false, isAllowedUri: url => Boolean(safeLink(url)) } }),
  TaskList,
  TaskItem.configure({ nested: true }),
  Placeholder.configure({ placeholder: 'Bắt đầu viết nội dung...', includeChildren: true }),
  LabStyleMark,
  LabImage,
  LabAlignment,
]

function LabDocument({ editor, preview = false }: { editor: Editor | null; preview?: boolean }) {
  return <EditorContent editor={editor} className={'lab-rich-document ' + (preview ? 'lab-rich-preview' : 'lab-rich-page')} />
}

export function LabRichEditor({ value, onChange }: { value: RichDocument; onChange: (value: RichDocument) => void }) {
  const selection = useRef<{ from: number; to: number } | null>(null)
  const [, refresh] = useState(0)
  const [linkOpen, setLinkOpen] = useState(false)
  const [link, setLink] = useState('')
  const [linkError, setLinkError] = useState('')
  const [imageError, setImageError] = useState('')
  const [sizeOpen, setSizeOpen] = useState(false)
  const [selectedSize, setSelectedSize] = useState<Size>('normal')
  const sizeSelection = useRef<{ from: number; to: number } | null>(null)
  const imageInput = useRef<HTMLInputElement>(null)
  const editorRef = useRef<Editor | null>(null)
  const [slashMenu, setSlashMenu] = useState<SlashMenu | null>(null)
  const slashMenuRef = useRef<SlashMenu | null>(null)
  const slashListRef = useRef<HTMLDivElement>(null)
  const [slashIndex, setSlashIndex] = useState(0)
  const slashIndexRef = useRef(0)
  const dismissedSlash = useRef('')
  const closeSlash = () => { slashMenuRef.current = null; setSlashMenu(null); setSlashIndex(0); slashIndexRef.current = 0 }
  const updateSlash = (current: Editor) => {
    const { selection } = current.state
    if (!selection.empty || selection.$from.parent.type.name !== 'paragraph') { closeSlash(); return }
    const before = selection.$from.parent.textBetween(0, selection.$from.parentOffset)
    const match = before.match(/^\/([^\s/]*)$/)
    if (!match) { dismissedSlash.current = ''; closeSlash(); return }
    const from = selection.from - before.length
    if (dismissedSlash.current === `${from}:${before}`) { closeSlash(); return }
    const coords = current.view.coordsAtPos(selection.from)
    const menu = { from, to: selection.from, query: match[1], x: Math.max(8, Math.min(coords.left, window.innerWidth - 280)), y: coords.bottom + 6 }
    slashMenuRef.current = menu
    setSlashMenu(menu)
    setSlashIndex(0); slashIndexRef.current = 0
  }
  const runSlash = (index: number) => {
    const current = editorRef.current
    const menu = slashMenuRef.current
    const command = menu && matchingCommands(menu.query)[index]
    if (!current || !menu || !command) return
    closeSlash()
    current.chain().focus().deleteRange({ from: menu.from, to: menu.to }).run()
    if (command.label === 'Ảnh') imageInput.current?.click()
    else command.run(current)
  }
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
      handleKeyDown: (_view, event) => {
        const menu = slashMenuRef.current
        if (!menu) return false
        const count = matchingCommands(menu.query).length
        if (event.key === 'Escape') { dismissedSlash.current = `${menu.from}:/${menu.query}`; closeSlash(); return true }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          if (!count) return false
          const next = (slashIndexRef.current + (event.key === 'ArrowDown' ? 1 : -1) + count) % count
          slashIndexRef.current = next; setSlashIndex(next); return true
        }
        if (event.key === 'Enter' && count) { runSlash(slashIndexRef.current); return true }
        return false
      },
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
    onTransaction: ({ editor: current }) => { refresh(count => count + 1); updateSlash(current) },
  })
  editorRef.current = editor

  useEffect(() => {
    const list = slashListRef.current
    const selected = list?.querySelector<HTMLElement>('.lab-slash-option.is-selected')
    if (!list || !selected) return
    const listBounds = list.getBoundingClientRect()
    const selectedBounds = selected.getBoundingClientRect()
    if (selectedBounds.bottom > listBounds.bottom) list.scrollTop += selectedBounds.bottom - listBounds.bottom
    else if (selectedBounds.top < listBounds.top) list.scrollTop -= listBounds.top - selectedBounds.top
  }, [slashIndex, slashMenu?.query])

  useEffect(() => {
    if (editor && JSON.stringify(editor.getJSON()) !== JSON.stringify(value)) editor.commands.setContent(value, { emitUpdate: false })
  }, [editor, value])

  useEffect(() => {
    if (!editor) return
    const syncSize = () => {
      const { from, to } = editor.state.selection
      const previous = sizeSelection.current
      if (previous && previous.from === from && previous.to === to) return
      sizeSelection.current = { from, to }
      const size = editor.getAttributes('labStyle').size as Size
      setSelectedSize(sizes.includes(size) ? size : 'normal')
    }
    syncSize()
    editor.on('selectionUpdate', syncSize)
    return () => { editor.off('selectionUpdate', syncSize) }
  }, [editor])

  function tool(label: string, active: boolean, action: () => void, icon: ReactNode, disabled = false, shortcut?: string) {
    return <Button type="button" variant="ghost" title={shortcut ? `${label} (${shortcut})` : label} aria-label={label} aria-keyshortcuts={shortcut} aria-pressed={active} disabled={!editor || disabled}
      onPointerDown={event => {
        if (event.pointerType === 'mouse') event.preventDefault()
        if (editor) selection.current = { from: editor.state.selection.from, to: editor.state.selection.to }
      }} onClick={action}>{icon}</Button>
  }

  const currentStyle = { ...defaults, ...editor?.getAttributes('labStyle') } as LabStyle
  function setAlignment(alignment: Alignment) {
    editor?.chain().focus().command(({ tr }) => {
      const { from, to } = tr.selection
      const positions: number[] = []
      tr.doc.nodesBetween(from, to, (node, position) => {
        if (node.type.name === 'paragraph' || node.type.name === 'heading') positions.push(position)
      })
      if (!positions.length) {
        const cursor = tr.doc.resolve(from)
        for (let depth = cursor.depth; depth > 0; depth--) {
          const node = cursor.node(depth)
          if (node.type.name === 'paragraph' || node.type.name === 'heading') {
            positions.push(cursor.before(depth))
            break
          }
        }
      }
      for (const position of positions) {
        const node = tr.doc.nodeAt(position)
        if (node) tr.setNodeMarkup(position, undefined, { ...node.attrs, textAlign: alignment })
      }
      return positions.length > 0
    }).run()
  }
  function aligned(alignment: Alignment) {
    return !!editor && (editor.isActive('paragraph', { textAlign: alignment }) || editor.isActive('heading', { textAlign: alignment }))
  }
  function setStyle(key: StyleKey, value: string, keepSelection = false) {
    if (!editor || !allowed[key].includes(value)) return
    const next = { ...defaults, ...editor.getAttributes('labStyle'), size: selectedSize, [key]: value } as LabStyle
    if (key === 'size') {
      const { from, to } = editor.state.selection
      sizeSelection.current = { from, to }
      setSelectedSize(value as Size)
    }
    const chain = keepSelection ? editor.chain() : editor.chain().focus(undefined, { scrollIntoView: false })
    if (selection.current) chain.setTextSelection(selection.current)
    if (Object.keys(defaults).every(item => next[item as StyleKey] === defaults[item as StyleKey])) chain.unsetMark('labStyle').run()
    else chain.setMark('labStyle', next).run()
    if (!keepSelection) selection.current = null
  }

  function sizeSlider() {
    const step = Math.max(0, sizeSteps.indexOf(selectedSize))
    return <PopoverPrimitive.Root open={sizeOpen} onOpenChange={open => {
      if (open && editor) selection.current = { from: editor.state.selection.from, to: editor.state.selection.to }
      if (!open) selection.current = null
      setSizeOpen(open)
    }}>
      <PopoverPrimitive.Trigger asChild>
        <Button type="button" variant="ghost" className="lab-rich-size-trigger" disabled={!editor}
          aria-label={`Cỡ chữ ${step + 1}: ${sizeLabels[step]}`} title={`Cỡ chữ: ${step + 1} - ${sizeLabels[step]}`}>
          <span aria-hidden="true">S<sub>{step + 1}</sub></span>
        </Button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content sideOffset={6} align="start" className="lab-rich-size-popover">
          <label htmlFor="lab-rich-size-range">Cỡ chữ: {step + 1} - {sizeLabels[step]}</label>
          <input id="lab-rich-size-range" type="range" min="1" max="4" step="1" value={step + 1}
            aria-valuetext={sizeLabels[step]}
            onChange={event => setStyle('size', sizeSteps[Number(event.currentTarget.value) - 1], true)} />
          <span className="lab-rich-size-ticks" aria-hidden="true">{sizeSteps.map((size, index) => <span key={size}>{index + 1}</span>)}</span>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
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
      {sizeSlider()}
      {colorSelect([
        { value: 'default', label: 'Mặc định' }, { value: 'red', label: 'Đỏ' },
        { value: 'green', label: 'Xanh lá' }, { value: 'amber', label: 'Vàng đậm' }, { value: 'purple', label: 'Tím' },
      ])}
      <span className="lab-rich-divider" aria-hidden="true" />
      {tool('Căn trái', aligned('left'), () => setAlignment('left'), <AlignLeft size={17} />)}
      {tool('Căn giữa', aligned('center'), () => setAlignment('center'), <AlignCenter size={17} />)}
      {tool('Căn phải', aligned('right'), () => setAlignment('right'), <AlignRight size={17} />)}
      {tool('Căn đều', aligned('justify'), () => setAlignment('justify'), <AlignJustify size={17} />)}
      <span className="lab-rich-divider" aria-hidden="true" />
      {tool('Tiêu đề cấp 1', !!editor?.isActive('heading', { level: 1 }), () => editor?.chain().focus().toggleHeading({ level: 1 }).run(), <Heading1 size={17} />)}
      {tool('Tiêu đề cấp 2', !!editor?.isActive('heading', { level: 2 }), () => editor?.chain().focus().toggleHeading({ level: 2 }).run(), <Heading2 size={17} />)}
      {tool('Tiêu đề cấp 3', !!editor?.isActive('heading', { level: 3 }), () => editor?.chain().focus().toggleHeading({ level: 3 }).run(), <Heading3 size={17} />)}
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
    <LabDocument editor={editor} />
    {slashMenu && <div ref={slashListRef} className="lab-slash-menu" role="listbox" aria-label="Lệnh chèn khối" style={{ left: slashMenu.x, top: Math.max(8, Math.min(slashMenu.y, window.innerHeight - 340)) }} onMouseDown={event => event.preventDefault()}>
      <div className="lab-slash-hint">Gõ để tìm lệnh · ↑↓ chọn · Enter chèn</div>
      {matchingCommands(slashMenu.query).length ? matchingCommands(slashMenu.query).map((command, index) =>
        <button type="button" role="option" aria-selected={index === slashIndex} className={'lab-slash-option' + (index === slashIndex ? ' is-selected' : '')} key={command.label} onClick={() => runSlash(index)}>
          <span className="lab-slash-icon" aria-hidden="true">{command.icon}</span><span>{command.label}</span>
        </button>) : <p className="lab-slash-empty">Không tìm thấy lệnh</p>}
    </div>}
  </div>
}

export function LabRichPreview({ value }: { value: RichDocument }) {
  const editor = useEditor({ extensions, content: value, editable: false, immediatelyRender: true })
  return <LabDocument editor={editor} preview />
}
