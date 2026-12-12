import { useEffect, useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { resolve, type Screen } from "./route";
import { Base } from "./screens/Base";
import { ChartRoom } from "./screens/ChartRoom";
import { Dawn } from "./screens/Dawn";
import { Offline } from "./screens/Offline";
import { Stairs } from "./screens/Stairs";
import { Watch } from "./screens/Watch";
import { useSession } from "./session";
import { Tower } from "./Tower";

export function App() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { session, actions } = useSession();
  const { path, screen } = useMemo(() => resolve(pathname, session), [pathname, session]);

  useEffect(() => {
    if (path !== pathname) void navigate(path, { replace: true });
  }, [path, pathname, navigate]);

  const render = (shown: Screen, leaving: boolean) => {
    switch (shown.name) {
      case "checking":
        return null;
      case "offline":
        return <Offline onRetry={actions.reconnect} />;
      case "base":
        return <Base {...shown} actions={actions} />;
      case "stairs":
        return <Stairs {...shown} actions={actions} />;
      case "watch":
        return <Watch {...shown} leaving={leaving} actions={actions} />;
      case "dawn":
        return <Dawn {...shown} actions={actions} />;
      case "chart":
        return <ChartRoom {...shown} />;
    }
  };

  return <Tower screen={screen} render={render} />;
}
