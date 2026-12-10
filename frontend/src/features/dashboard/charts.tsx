// The two monthly charts (R-DASH-03, R-DASH-05), following the dataviz guidance:
// one series each, so no legend; thin marks; recessive grid; a tooltip on hover; a table
// for screen readers.
import { format } from "date-fns";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { money, parseDate } from "../../lib/format";

type Month = { month: string; won_count: number; won_value: number };

const AXIS = { fill: "#5C7279", fontSize: 11, fontFamily: "JetBrains Mono, monospace" };
const GRID = "#E6ECEE";

/** "Dec*" for the current month, which is only to date. */
export function monthLabel(iso: string, last: boolean) {
  return format(parseDate(iso), "MMM") + (last ? "*" : "");
}

function rows(months: Month[]) {
  return months.map((m, i) => ({ ...m, label: monthLabel(m.month, i === months.length - 1) }));
}

function TipBox({ title, value }: { title: string; value: string }) {
  return (
    <div className="chart-tip">
      <div className="tip-title">{title}</div>
      <div className="tip-value">{value}</div>
    </div>
  );
}

function fullMonth(iso: string, last: boolean) {
  return format(parseDate(iso), "MMMM yyyy") + (last ? " (to date)" : "");
}

/** Round axis ticks from 0: about four steps of 1, 2, 2.5 or 5 times a power of ten. */
export function niceTicks(max: number, steps = 4): number[] {
  if (max <= 0) return [0, 1];
  const rough = max / steps;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough)!;
  const ticks = [];
  for (let t = 0; t < max + step; t += step) ticks.push(t);
  return ticks;
}

/** Compact money for the axis: $0, $30K, $1.2M. */
function axisMoney(cents: number) {
  return money(cents, { compact: true });
}

export function RevenueChart({ months }: { months: Month[] }) {
  const data = rows(months);
  const lastIndex = data.length - 1;
  const ticks = niceTicks(Math.max(...data.map((m) => m.won_value)));
  return (
    <figure className="chart" aria-label="Revenue won per month">
      <div aria-hidden="true">
        <ResponsiveContainer width="100%" height={280}>
          <AreaChart data={data} margin={{ top: 12, right: 14, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="won-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#06D6A0" stopOpacity={0.3} />
                <stop offset="100%" stopColor="#06D6A0" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} interval={0} dy={6} />
            <YAxis
              ticks={ticks}
              domain={[0, ticks.at(-1)!]}
              tickFormatter={axisMoney}
              tick={AXIS}
              tickLine={false}
              axisLine={false}
              width={56}
            />
            <Tooltip
              cursor={{ stroke: "#B8C6CA", strokeWidth: 1 }}
              content={({ active, payload }) =>
                active && payload?.[0] ? (
                  <TipBox
                    title={fullMonth(payload[0].payload.month, payload[0].payload === data[lastIndex])}
                    value={`${money(payload[0].payload.won_value)} won`}
                  />
                ) : null
              }
            />
            <Area
              type="linear"
              dataKey="won_value"
              stroke="#06A77D"
              strokeWidth={2}
              fill="url(#won-fill)"
              dot={{ r: 4, fill: "#fff", stroke: "#06A77D", strokeWidth: 2 }}
              activeDot={{ r: 5, fill: "#06A77D", stroke: "#fff", strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <MonthTable
        caption="Revenue won per month"
        months={months}
        value={(m) => money(m.won_value)}
        heading="Revenue won"
      />
    </figure>
  );
}

export function DealsWonChart({ months }: { months: Month[] }) {
  const data = rows(months);
  const lastIndex = data.length - 1;
  const ticks = niceTicks(Math.max(...data.map((m) => m.won_count))).filter(Number.isInteger);
  return (
    <figure className="chart" aria-label="Deals won per month">
      <div aria-hidden="true">
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={data} margin={{ top: 18, right: 6, bottom: 0, left: 0 }} barCategoryGap="22%">
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} interval={0} dy={6} />
            <YAxis
              ticks={ticks}
              domain={[0, ticks.at(-1)!]}
              allowDecimals={false}
              tick={AXIS}
              tickLine={false}
              axisLine={false}
              width={28}
            />
            <Tooltip
              cursor={{ fill: "rgba(7, 59, 76, 0.04)" }}
              content={({ active, payload }) =>
                active && payload?.[0] ? (
                  <TipBox
                    title={fullMonth(payload[0].payload.month, payload[0].payload === data[lastIndex])}
                    value={`${payload[0].payload.won_count} won`}
                  />
                ) : null
              }
            />
            <Bar dataKey="won_count" radius={[4, 4, 0, 0]} isAnimationActive={false}>
              {data.map((m, i) => (
                <Cell key={m.month} fill={i === lastIndex ? "#F78C6B" : "#FFC145"} />
              ))}
              <LabelList dataKey="won_count" position="top" style={{ ...AXIS, fill: "#073B4C" }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <MonthTable
        caption="Deals won per month"
        months={months}
        value={(m) => String(m.won_count)}
        heading="Deals won"
      />
    </figure>
  );
}

function MonthTable({
  caption,
  months,
  value,
  heading,
}: {
  caption: string;
  months: Month[];
  value: (m: Month) => string;
  heading: string;
}) {
  return (
    <table className="visually-hidden" data-testid={`table-${heading.toLowerCase().replace(" ", "-")}`}>
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th>Month</th>
          <th>{heading}</th>
        </tr>
      </thead>
      <tbody>
        {months.map((m, i) => (
          <tr key={m.month}>
            <td>{fullMonth(m.month, i === months.length - 1)}</td>
            <td>{value(m)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
