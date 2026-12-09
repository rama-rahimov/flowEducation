import Link from 'next/link';

export default function TeacherDashboardPage() {
  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <h1 className="h3 mb-0">Dashboard</h1>
        <span className="flow-badge-soft">Trial · ends 30 Nov 2026</span>
      </div>

      <div className="row g-3 mb-4">
        <div className="col-md-4">
          <div className="flow-card p-3">
            <div className="text-secondary small">Classes today</div>
            <div className="flow-kpi mt-2">3</div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="flow-card p-3">
            <div className="text-secondary small">Next class</div>
            <div className="flow-kpi mt-2">16:00</div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="flow-card p-3">
            <div className="text-secondary small">Access expires</div>
            <div className="flow-kpi mt-2">30 Nov</div>
          </div>
        </div>
      </div>

      <div className="flow-card p-4">
        <h2 className="h5 mb-3">Today</h2>
        <div className="table-responsive">
          <table className="table align-middle mb-0 flow-table-even">
            <colgroup>
              <col />
              <col />
              <col />
            </colgroup>
            <thead>
              <tr>
                <th>Time</th>
                <th>Type</th>
                <th>Participants</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>16:00</td>
                <td>Private</td>
                <td>Anna Koval</td>
              </tr>
              <tr>
                <td>18:00</td>
                <td>Group</td>
                <td>Group "A2" · 12 students</td>
              </tr>
              <tr>
                <td>19:30</td>
                <td>Private</td>
                <td>Mark Turner</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="flow-card p-4 mt-3">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div>
            <div className="text-secondary small">Payouts</div>
            <div className="mt-2">
              <span className="badge rounded-pill bg-success-subtle text-success">Ready to pay out</span>
            </div>
          </div>
          <Link href="/admin/payouts" className="btn btn-outline-secondary btn-sm">
            View history
          </Link>
        </div>
      </div>
    </div>
  );
}
