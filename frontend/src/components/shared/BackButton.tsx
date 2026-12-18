import { ArrowLeft } from 'lucide-react'
import { useNavigate } from 'react-router'

export function BackButton() {
  const navigate = useNavigate()
  return <div className="actions"><button type="button" className="back-link" onClick={() => {
    if (typeof window.history.state?.idx === 'number' && window.history.state.idx > 0) navigate(-1)
    else navigate('/', { replace: true })
  }}><ArrowLeft size={18} aria-hidden="true" /> Quay lại</button></div>
}
