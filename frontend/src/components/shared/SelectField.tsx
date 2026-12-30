import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type Option = { value: string; label: string }

type Props = {
  value: string
  onValueChange: (value: string) => void
  options: Option[]
  'aria-label': string
  disabled?: boolean
  required?: boolean
  className?: string
  prefix?: string
}

const EMPTY_VALUE = '__mini_social_empty__'

export function SelectField({ value, onValueChange, options, disabled, required, className, prefix, ...props }: Props) {
  return <Select value={value || EMPTY_VALUE} onValueChange={next => onValueChange(next === EMPTY_VALUE ? '' : next)} disabled={disabled} required={required}>
    <SelectTrigger aria-label={props['aria-label']} size="lg" className={'app-select-trigger' + (className ? ' ' + className : '')}>
      {prefix && <span>{prefix}:</span>}<SelectValue />
    </SelectTrigger>
    <SelectContent className="app-select-content">
      {options.map(option => <SelectItem key={option.value} value={option.value || EMPTY_VALUE}>{option.label}</SelectItem>)}
    </SelectContent>
  </Select>
}
