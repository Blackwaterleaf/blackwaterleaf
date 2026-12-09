import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { lazy, Suspense } from "react";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { AppShell } from "./components/AppShell";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";

const Community = lazy(() => import("./pages/Community"));
const Explore = lazy(() => import("./pages/Explore"));
const Knowledge = lazy(() => import("./pages/Knowledge"));
const Profile = lazy(() => import("./pages/Profile"));
const Realm = lazy(() => import("./pages/Realm"));
const FlowDestination = lazy(() => import("./pages/FlowDestination"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const AccountAccess = lazy(() => import("./pages/AccountAccess"));
const Marketplace = lazy(() => import("./pages/Marketplace"));
const MarketplaceProduct = lazy(() => import("./pages/MarketplaceProduct"));
const SpeciesIdentification = lazy(
  () => import("./pages/SpeciesIdentification")
);
const SpeciesKnowledge = lazy(() => import("./pages/SpeciesKnowledge"));

function RouteLoading() {
  return (
    <div className="app-content">
      <section className="state-panel" role="status" aria-live="polite">
        SEITE WIRD GELADEN …
      </section>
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
              <Route path={"/community"} component={Community} />
              <Route
                path={"/assistant/identify"}
                component={SpeciesIdentification}
              />
              <Route path={"/assistant"} component={SpeciesIdentification} />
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
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
