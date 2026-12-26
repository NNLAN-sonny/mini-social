import assert from 'node:assert/strict'
import test from 'node:test'
import { sectionHeading, freeformPublicationIssues, freeformSections } from './document.ts'

const paragraph = value => ({ type: 'paragraph', content: [{ type: 'text', text: value }] })
const doc = content => ({ type: 'doc', content })
test('required sections keep identity when their visible titles change', () => {
  const description = sectionHeading('description')[0]
  description.content[0].text = 'Triệu chứng thực tế'
  const value = doc([description, paragraph('Không mở được đơn hàng'), ...sectionHeading('resolution'), paragraph('Kiểm tra cấu hình kết nối')])
  assert.deepEqual(freeformPublicationIssues(value), [])
  assert.equal(freeformSections(value).documents.description.length, 1)
  assert.deepEqual(freeformSections(JSON.parse(JSON.stringify(value))), freeformSections(value))
})
test('plain content does not require section identities', () => {
  const heading = sectionHeading('description')[0]
  delete heading.attrs.sectionKind
  assert.equal(freeformPublicationIssues(doc([heading, paragraph('Nội dung')])).length, 0)
})
test('image-only content requires text; optional headings can repeat', () => {
  assert.equal(freeformPublicationIssues(doc([...sectionHeading('description'), ...sectionHeading('resolution')])).length, 0)
  assert.deepEqual(freeformPublicationIssues(doc([{ type: 'labImage' }])), ['Bổ sung nội dung bài viết.'])
  assert.deepEqual(freeformPublicationIssues(doc([...sectionHeading('description'), paragraph('Lỗi'), ...sectionHeading('description')])), [])
})
test('subheadings stay in the section but another H1 ends it', () => {
  const value = doc([...sectionHeading('description'), { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Chi tiết' }] }, paragraph('Lỗi kết nối'), { type: 'heading', attrs: { level: 1 } }, paragraph('Ngoài phần mô tả')])
  assert.equal(freeformSections(value).documents.description.length, 3)
})
