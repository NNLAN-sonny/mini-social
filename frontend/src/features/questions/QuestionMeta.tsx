import { CheckCircle2, Clock3 } from 'lucide-react'
import { Badge } from '@/components/shared/Badge'
import { SelectField } from '@/components/shared/SelectField'
import type { Question } from './question-api'

export function QuestionTag() {
  return <Badge>[Hỏi đáp]</Badge>
}

export function QuestionMeta({question:q,showTag=true}:{question:Question;showTag?:boolean}) {
  const answered=q.status==='answered'
  return <div className="qa-meta">
    {showTag && <QuestionTag/>}
    <Badge className="qa-status" tone={answered?'success':'warning'}>
      {answered?<CheckCircle2 size={15} aria-hidden="true"/>:<Clock3 size={15} aria-hidden="true"/>}
      {answered?'Đã phản hồi':'Chưa phản hồi'}
    </Badge>
  </div>
}

export function QuestionStatusFilter({value,onValueChange}:{value:string;onValueChange:(value:string)=>void}) {
  return <SelectField aria-label="Trạng thái phản hồi" value={value} onValueChange={onValueChange}
    options={[{value:'all',label:'Tất cả trạng thái'},{value:'unanswered',label:'Chưa phản hồi'},{value:'answered',label:'Đã phản hồi'}]}/>
}
