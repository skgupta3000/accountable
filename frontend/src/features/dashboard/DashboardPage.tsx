import { Plus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { countOf, dateTime, greeting, longDate, money, parseDate, shortDate } from "../../lib/format";
import type { Activity } from "../../lib/types";
import { AlertBadge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { PageHeader } from "../../ui/PageHeader";
import { Panel } from "../../ui/Panel";
import { useSaveActivity } from "../activities/api";
import { TypeIcon } from "../activities/TypeIcon";
import "../activities/activities.css";
import { DealForm } from "../deals/DealForm";
import { stageInfo } from "../deals/stages";
import { useDashboard, type Dashboard } from "./api";
import { DealsWonChart, RevenueChart } from "./charts";
import "./dashboard.css";

/** The dashboard, as in mockup D (R-DASH-01 to R-DASH-08). */
export function DashboardPage() {
  const dashboard = useDashboard();
  const [adding, setAdding] = useState(false);
  const now = new Date();
  return (
    <>
      <PageHeader
        title="Dashboard"
        sub={
          <>
            <em className="greeting">{greeting(now)}</em> Here is how sales are going, as of {longDate(now)}.
          </>
        }
        actions={
          <Button variant="primary" icon={<Plus size={16} strokeWidth={2.2} />} onClick={() => setAdding(true)}>
            New deal
          </Button>
        }
      />
      {dashboard.data ? (
        <Content data={dashboard.data} />
      ) : dashboard.isError ? (
        <p className="notice error">The dashboard couldn't be loaded. Refresh the page to try again.</p>
      ) : (
        <p className="muted">Loading the dashboard…</p>
      )}
      <DealForm open={adding} onOpenChange={setAdding} />
    </>
  );
}

function Content({ data }: { data: Dashboard }) {
  const { kpis } = data;
  const lastMonth = data.monthly.at(-2);
  return (
    <div className="dash">
      <section className="kpis" aria-label="Key figures">
        <Kpi label="Revenue won this month" value={money(kpis.won_this_month)} testId="kpi-won">
          <span className="mono">{money(kpis.won_last_month)}</span> in{" "}
          {lastMonth ? parseDate(lastMonth.month).toLocaleString("en-US", { month: "long" }) : "last month"}
        </Kpi>
        <Kpi label="Open pipeline" value={money(kpis.open_value)} testId="kpi-open">
          {countOf(kpis.open_count, "open deal", "open deals")}
        </Kpi>
        <Kpi label="Expected revenue" value={money(kpis.expected)} testId="kpi-expected">
          Value × probability of close
        </Kpi>
        <Kpi label="Late deals" value={String(kpis.late_count)} testId="kpi-late">
          {kpis.late_count > 0 ? (
            <Link to="/deals?late=true" className="plain-link">
              <AlertBadge>Needs attention</AlertBadge>
            </Link>
          ) : (
            "None past their close date"
          )}
        </Kpi>
      </section>

      <div className="row two-one">
        <Panel
          title="Revenue won"
          meta={`Last 12 months by close date · *${parseDate(data.today).toLocaleString("en-US", { month: "long" })} to date`}
        >
          <RevenueChart months={data.monthly} />
        </Panel>
        <Panel title="Sales funnel" meta="Deals created in the last 12 months">
          <Funnel funnel={data.funnel} />
        </Panel>
      </div>

      <div className="row halves">
        <Panel title="Deals won" meta="Count per month">
          <DealsWonChart months={data.monthly} />
        </Panel>
        <Panel
          title="Open pipeline"
          meta={
            <span className="mono">
              {money(data.pipeline.value)} · {money(data.pipeline.expected)} expected
            </span>
          }
        >
          <OpenPipeline pipeline={data.pipeline} />
        </Panel>
      </div>

      <div className="row halves">
        <FollowUps items={data.follow_ups} />
        <Panel title="Recent activity" meta="All records">
          {data.recent_activity.length ? (
            <ShowSome items={data.recent_activity} label="Recent activity" more={(n) => `Show ${n} more`}>
              {(shown) => (
                <ul className="dash-list" aria-label="Recent activity">
                  {shown.map((a) => (
                    <li key={a.id} className="dash-item">
                      <TypeIcon type={a.type} />
                      <div className="li-main">
                        <div>{a.description}</div>
                        <div className="li-sub">
                          <RecordLink activity={a} /> · {dateTime(a.occurred_at)}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </ShowSome>
          ) : (
            <p className="muted">Nothing logged yet. Activities you log on contacts and deals show here.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}

function Kpi({
  label,
  value,
  testId,
  children,
}: {
  label: string;
  value: string;
  testId: string;
  children: React.ReactNode;
}) {
  return (
    <div className="panel kpi" data-testid={testId}>
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      <div className="note">{children}</div>
    </div>
  );
}

function Funnel({ funnel }: { funnel: Dashboard["funnel"] }) {
  const top = Math.max(1, ...funnel.stages.map((s) => s.value));
  return (
    <div className="funnel">
      {funnel.stages.map((s) => {
        const info = stageInfo(s.stage);
        return (
          <div key={s.stage} className="funnel-row" data-stage={s.stage}>
            <div className="top">
              <span>
                {info.label} <span className="li-sub">· {countOf(s.count, "deal", "deals")}</span>
              </span>
              <span className="mono" title={money(s.value)}>
                {money(s.value, { compact: true })}
              </span>
            </div>
            <div className="track" aria-hidden="true">
              <div className="bar" style={{ width: `${(s.value / top) * 100}%`, background: info.color }} />
            </div>
          </div>
        );
      })}
      <p className="li-sub">{Math.round(funnel.won_share * 100)}% of the value that entered the funnel was won.</p>
    </div>
  );
}

function OpenPipeline({ pipeline }: { pipeline: Dashboard["pipeline"] }) {
  const total = pipeline.value || 1;
  return (
    <>
      <div className="segments" aria-hidden="true">
        {pipeline.stages
          .filter((s) => s.value > 0)
          .map((s) => (
            <div
              key={s.stage}
              style={{ flexGrow: s.value / total, background: stageInfo(s.stage).color }}
              title={`${stageInfo(s.stage).label}: ${money(s.value)}`}
            />
          ))}
      </div>
      <table className="stage-table">
        <thead>
          <tr>
            <th>Stage</th>
            <th className="r">Deals</th>
            <th className="r">Value</th>
            <th className="r">Expected</th>
          </tr>
        </thead>
        <tbody>
          {pipeline.stages.map((s) => (
            <tr key={s.stage}>
              <td>
                <span className="sq" style={{ background: stageInfo(s.stage).color }} aria-hidden="true" />
                {stageInfo(s.stage).label}
              </td>
              <td className="r mono">{s.count}</td>
              <td className="r mono">{money(s.value)}</td>
              <td className="r mono">{money(s.expected)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function FollowUps({ items }: { items: Activity[] }) {
  const overdue = items.filter((a) => a.overdue).length;
  const upcoming = items.length - overdue;
  const meta = items.length === 0 ? "" : `${overdue} overdue, ${upcoming} in the next 2 weeks`;
  return (
    <Panel title="Follow-ups" meta={meta}>
      {items.length ? (
        <ShowSome
          items={items}
          label="Follow-ups"
          more={(n) => `Show ${n} more ${n === 1 ? "follow-up" : "follow-ups"}`}
        >
          {(shown) => (
            <ul className="dash-list" aria-label="Follow-ups">
              {shown.map((a) => (
                <FollowUpRow key={a.id} activity={a} />
              ))}
            </ul>
          )}
        </ShowSome>
      ) : (
        <p className="muted">No follow-ups due in the next two weeks.</p>
      )}
    </Panel>
  );
}

function FollowUpRow({ activity }: { activity: Activity }) {
  const save = useSaveActivity();
  const [done, setDone] = useState(false);
  return (
    <li className={`dash-item${done ? " done" : ""}`}>
      <input
        type="checkbox"
        className="box"
        checked={done}
        aria-label={`Follow-up done: ${activity.description}`}
        onChange={(e) => {
          const next = e.target.checked;
          setDone(next);
          save.mutate({ id: activity.id, body: { follow_up_done: next } }, { onError: () => setDone(!next) });
        }}
      />
      <div className="li-main">
        <div>{activity.description}</div>
        <div className="li-sub">
          {activity.contact_name && activity.contact_id ? (
            <>
              {activity.deal_id ? (
                activity.contact_name
              ) : (
                <Link to={`/contacts/${activity.contact_id}`}>{activity.contact_name}</Link>
              )}
              {activity.deal_id ? " · " : ""}
            </>
          ) : null}
          {activity.deal_id ? <Link to={`/deals/${activity.deal_id}`}>{activity.deal_name}</Link> : null}
        </div>
      </div>
      <div className={`due${activity.overdue ? " over" : ""}`}>
        {activity.overdue ? "Overdue · " : ""}
        {shortDate(activity.follow_up_date!)}
      </div>
    </li>
  );
}

/** The first few items, as in mockup D, with a button for the rest. */
const FIRST = 6;
function ShowSome<T>({
  items,
  more,
  children,
}: {
  items: T[];
  label: string;
  more: (n: number) => string;
  children: (shown: T[]) => React.ReactNode;
}) {
  const [all, setAll] = useState(false);
  const hidden = items.length - FIRST;
  return (
    <>
      {children(all ? items : items.slice(0, FIRST))}
      {hidden > 0 ? (
        <button type="button" className="show-more" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : more(hidden)}
        </button>
      ) : null}
    </>
  );
}

function RecordLink({ activity }: { activity: Activity }) {
  if (activity.deal_id) return <Link to={`/deals/${activity.deal_id}`}>{activity.deal_name}</Link>;
  if (activity.contact_id) return <Link to={`/contacts/${activity.contact_id}`}>{activity.contact_name}</Link>;
  return null;
}
