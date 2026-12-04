import { Link } from "react-router";
import { PageHeader } from "./PageHeader";
import { Panel } from "./Panel";

export function NotFound({ what = "page" }: { what?: string }) {
  return (
    <>
      <PageHeader title="Not found" />
      <Panel>
        <p style={{ margin: 0 }}>
          That {what} doesn't exist. It may have been deleted. <Link to="/">Go to the dashboard</Link>.
        </p>
      </Panel>
    </>
  );
}
