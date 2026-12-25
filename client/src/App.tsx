import NotFound from "@/pages/NotFound";
import { lazy, Suspense } from "react";
import { Redirect, Route, Switch, useLocation } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { AppShell } from "./components/AppShell";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
// Alte Adressen (Runde 1 V2): Weiterleitung auf die echten Seiten
const LEGACY_REDIRECTS: Record<string, string> = {
  "/account": "/login",
  "/legal": "/impressum",
  "/plant": "/world/botany",
  "/aquarium": "/world/aquarium",
  "/terrarium": "/world/terrarium",
  "/botanik": "/world/botany",
  "/aquaristik": "/world/aquarium",
  "/terraristik": "/world/terrarium",
  "/support": "/",
};
function LegacyRedirect() {
  const [loc] = useLocation();
  return <Redirect to={LEGACY_REDIRECTS[loc] ?? "/"} replace />;
}

const Community = lazy(() => import("./pages/Community"));
const Explore = lazy(() => import("./pages/Explore"));
const Knowledge = lazy(() => import("./pages/Knowledge"));
const Profile = lazy(() => import("./pages/Profile"));
const DataBackup = lazy(() => import("./pages/DataBackup"));
const Realm = lazy(() => import("./pages/Realm"));
const FlowDestination = lazy(() => import("./pages/FlowDestination"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const AccountAccess = lazy(() => import("./pages/AccountAccess"));
const Marketplace = lazy(() => import("./pages/Marketplace"));
const MarketplaceProduct = lazy(() => import("./pages/MarketplaceProduct"));
const MapArea = lazy(() => import("./pages/MapArea"));
const SpeciesIdentification = lazy(
  () => import("./pages/SpeciesIdentification")
);
const AiHub = lazy(() => import("./pages/AiHub"));
const Impressum = lazy(() =>
  import("./pages/Legal").then(m => ({ default: m.Impressum }))
);
const Datenschutz = lazy(() =>
  import("./pages/Legal").then(m => ({ default: m.Datenschutz }))
);
const SpeciesKnowledge = lazy(() => import("./pages/SpeciesKnowledge"));

function RouteLoading() {
  return (
    <div
      className="app-content"
      role="status"
      aria-live="polite"
      aria-label="Seite wird geladen"
    >
      <div className="route-skeleton" aria-hidden="true">
        <div className="route-skeleton__bar route-skeleton__bar--eyebrow" />
        <div className="route-skeleton__bar route-skeleton__bar--title" />
        <div className="route-skeleton__bar route-skeleton__bar--text" />
        <div className="route-skeleton__cards">
          <div className="route-skeleton__card" />
          <div className="route-skeleton__card" />
          <div className="route-skeleton__card" />
        </div>
      </div>
    </div>
  );
}

function Router() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <Switch>
        <Route path={"/admin"} component={AdminDashboard} />
        <Route path={"/admin/:section"} component={AdminDashboard} />
        <Route path={"/login"} component={AccountAccess} />
        <Route path={"/register"} component={AccountAccess} />
        <Route path={"/forgot-password"} component={AccountAccess} />
        <Route path={"/verify-email"} component={AccountAccess} />
        <Route path={"/reset-password"} component={AccountAccess} />
        <Route>
          <AppShell>
            <Switch>
              <Route path={"/"} component={Home} />
              <Route path={"/explore"} component={Explore} />
              <Route path={"/map"} component={MapArea} />
              <Route path={"/community"} component={Community} />
              <Route
                path={"/assistant/identify"}
                component={SpeciesIdentification}
              />
              <Route path={"/assistant"} component={AiHub} />
              <Route path={"/profile/backup"} component={DataBackup} />
              <Route path={"/profile/settings"} component={Profile} />
              <Route path={"/profile"} component={Profile} />
              <Route
                path={"/knowledge/species/:scientificName"}
                component={SpeciesKnowledge}
              />
              <Route path={"/knowledge"} component={Knowledge} />
              <Route
                path={"/marketplace/product/:id"}
                component={MarketplaceProduct}
              />
              <Route path={"/marketplace"} component={Marketplace} />
              <Route path={"/flow/:flow"} component={FlowDestination} />
              <Route path={"/world/:realm"} component={Realm} />
              <Route path={"/account"} component={LegacyRedirect} />
              <Route path={"/legal"} component={LegacyRedirect} />
              <Route path={"/plant"} component={LegacyRedirect} />
              <Route path={"/aquarium"} component={LegacyRedirect} />
              <Route path={"/terrarium"} component={LegacyRedirect} />
              <Route path={"/botanik"} component={LegacyRedirect} />
              <Route path={"/aquaristik"} component={LegacyRedirect} />
              <Route path={"/terraristik"} component={LegacyRedirect} />
              <Route path={"/support"} component={LegacyRedirect} />
              <Route path={"/impressum"} component={Impressum} />
              <Route path={"/datenschutz"} component={Datenschutz} />
              <Route path={"/404"} component={NotFound} />
              <Route component={NotFound} />
            </Switch>
          </AppShell>
        </Route>
      </Switch>
    </Suspense>
  );
}

// NOTE: About Theme
// - First choose a default theme according to your design style (dark or light bg), than change color palette in index.css
//   to keep consistent foreground/background color across components
// - If you want to make theme switchable, pass `switchable` ThemeProvider and use `useTheme` hook

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider
        defaultTheme="dark"
        // switchable
      >
        <Router />
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
