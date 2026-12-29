import { Link } from 'react-router'
import { ArrowLeft, ArrowRight, BellRing } from 'lucide-react'
import { State } from '@/components/shared/State'
import { noticeTime, usePublicNotices } from './notices'

function NoticeList({ notices }: { notices: ReturnType<typeof usePublicNotices> }) {
  return <ul className="notice-list">{notices.map((notice) => <li key={notice.id}>
    <Link className="notice-link" to={`/articles/${notice.code}`}>
      <div><strong>{notice.title}</strong>{notice.summary && <p>{notice.summary}</p>}
        <div className="metadata"><span>Mã bài {notice.code}</span><span>Đang diễn ra</span><span>{notice.scope}</span>
          <span>Cập nhật {noticeTime(notice.updatedAt)}</span></div>
      </div>
      <ArrowRight size={18} aria-hidden="true" />
    </Link>
  </li>)}</ul>
}

export function HomeNotices() {
  const notices = usePublicNotices()
  if (!notices.length) return null
  return <section className="notice">
    <div className="notice-heading"><BellRing size={19} /><h2>Sự cố đang diễn ra</h2></div>
    <NoticeList notices={notices.slice(0, 3)} />
    {notices.length > 3 && <Link className="text-link notice-more" to="/incidents">Xem tất cả sự cố <ArrowRight size={16} /></Link>}
  </section>
}

export function PublicNoticesPage() {
  const notices = usePublicNotices()
  return <div className="stack">
    <Link className="back-link" to="/"><ArrowLeft size={17} aria-hidden="true" /> Về cẩm nang</Link>
    {notices.length ? <section className="panel stack compact"><h1>Sự cố đang diễn ra</h1><NoticeList notices={notices} /></section>
      : <State title="Không có sự cố đang ghim"><p>Bạn vẫn có thể tra cứu bài hướng dẫn trong kho.</p></State>}
  </div>
}

export function ArticleIncident({ code }: { code: number }) {
  const notice = usePublicNotices().find((item) => item.code === code)
  return notice ? <Link className="notice notice-heading" to="/incidents">
    <BellRing size={18} /> Sự cố đang diễn ra — {noticeTime(notice.updatedAt)}
  </Link> : null
}
