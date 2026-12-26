import { EmptyState, PageHeader, Search } from '../../components/Controls.jsx'
import { Icon } from '../../components/Icon.jsx'

export function History({ navigate }) {
  return (
    <div className="page">
      <PageHeader title="History" description="Review past dictations saved on this device.">
        <span className="badge"><Icon name="lock" size={15} />History disabled</span>
      </PageHeader>
      <div className="toolbar">
        <Search label="Search history" disabled />
        <select aria-label="Filter by date" disabled>
          <option>All dates</option><option>Today</option><option>Last 7 days</option>
        </select>
      </div>
      <EmptyState icon="history" title="No saved dictations">
        <p>History is off by default. VoxType saves no transcripts here. Search and filters will be available with local history.</p>
        <button className="button" onClick={() => navigate('privacy')}>Privacy settings <Icon name="arrow" size={16} /></button>
      </EmptyState>
    </div>
  )
}
