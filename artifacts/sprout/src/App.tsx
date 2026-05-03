import { useEffect, useRef } from "react";
import { ClerkProvider, SignIn, SignUp, useClerk, useUser, useAuth, Show } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { shadcn } from "@clerk/themes";
import { Switch, Route, useLocation, Router as WouterRouter, Redirect } from "wouter";
import { queryClient, setUnauthorizedHandler } from "./lib/queryClient";
import { QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useGetMe, getGetMeQueryKey, setAuthTokenGetter } from "@workspace/api-client-react";

import NotFound from "@/pages/not-found";
import Home from "@/pages/home";
import Onboarding from "@/pages/onboarding";
import Garden from "@/pages/garden";
import AddPlant from "@/pages/add-plant";
import PlantProfile from "@/pages/plant-profile";
import Settings from "@/pages/settings";
import Discover from "@/pages/discover";
import Shopping from "@/pages/shopping";
import { GardenMapPage } from "@/pages/garden-map";

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

if (!clerkPubKey) {
  throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY");
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "#c4622d",
    colorForeground: "#1a3a2a",
    colorMutedForeground: "#8aab8c",
    colorDanger: "#dc2626",
    colorBackground: "#ffffff",
    colorInput: "#f5f0e8",
    colorInputForeground: "#1a3a2a",
    colorNeutral: "#e8e4de",
    fontFamily: "'DM Sans', sans-serif",
    borderRadius: "12px",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-white rounded-2xl w-[440px] max-w-full overflow-hidden shadow-md",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "font-serif text-forest",
    headerSubtitle: "font-sans text-sage",
    socialButtonsBlockButtonText: "font-sans text-forest",
    formFieldLabel: "font-sans text-forest",
    footerActionLink: "font-sans text-terracotta",
    footerActionText: "font-sans text-sage",
    dividerText: "font-sans text-sage",
    formButtonPrimary: "bg-terracotta hover:bg-terracotta/90 font-sans",
    formFieldInput: "border-border-color bg-cream font-sans text-forest",
  },
};

function SignInPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-cream px-4">
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </div>
  );
}

function SignUpPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-cream px-4">
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </div>
  );
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const queryClientRef = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (
        prevUserIdRef.current !== undefined &&
        prevUserIdRef.current !== userId
      ) {
        queryClientRef.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, queryClientRef]);

  return null;
}

function ClerkTokenProvider() {
  const { getToken } = useAuth();

  useEffect(() => {
    setAuthTokenGetter(() => getToken());
    return () => setAuthTokenGetter(null);
  }, [getToken]);

  return null;
}

function UnauthorizedRedirectHandler() {
  const [, setLocation] = useLocation();
  const { signOut } = useClerk();

  useEffect(() => {
    setUnauthorizedHandler(() => {
      signOut().then(() => setLocation("/sign-in"));
    });
    return () => setUnauthorizedHandler(() => {});
  }, [setLocation, signOut]);

  return null;
}

function RootRedirect() {
  const { isSignedIn, isLoaded } = useUser();
  const { data: user, isLoading: userLoading } = useGetMe({ query: { enabled: isSignedIn ?? false, queryKey: getGetMeQueryKey() } });

  if (!isLoaded || (isSignedIn && userLoading)) {
    return (
      <div className="min-h-[100dvh] bg-cream flex items-center justify-center">
        <div className="w-8 h-8 rounded-full bg-sage-light animate-pulse" />
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <Show when="signed-out">
        <Redirect to="/sign-in" />
      </Show>
    );
  }

  if (!user?.climateProfile) {
    return <Redirect to="/onboarding" />;
  }

  return <Redirect to="/home" />;
}

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const { isSignedIn, isLoaded } = useUser();

  if (!isLoaded) {
    return (
      <div className="min-h-[100dvh] bg-cream flex items-center justify-center">
        <div className="w-8 h-8 rounded-full bg-sage-light animate-pulse" />
      </div>
    );
  }

  if (!isSignedIn) {
    return <Redirect to="/sign-in" />;
  }

  return <Component />;
}

function AppRouter() {
  return (
    <Switch>
      <Route path="/" component={RootRedirect} />
      <Route path="/sign-in/*?" component={SignInPage} />
      <Route path="/sign-up/*?" component={SignUpPage} />
      <Route path="/onboarding">
        <ProtectedRoute component={Onboarding} />
      </Route>
      <Route path="/home">
        <ProtectedRoute component={Home} />
      </Route>
      <Route path="/garden">
        <ProtectedRoute component={Garden} />
      </Route>
      <Route path="/add-plant">
        <ProtectedRoute component={AddPlant} />
      </Route>
      <Route path="/plant/:plantId">
        <ProtectedRoute component={PlantProfile} />
      </Route>
      <Route path="/settings">
        <ProtectedRoute component={Settings} />
      </Route>
      <Route path="/discover">
        <ProtectedRoute component={Discover} />
      </Route>
      <Route path="/shopping">
        <ProtectedRoute component={Shopping} />
      </Route>
      <Route path="/garden/map">
        <ProtectedRoute component={GardenMapPage} />
      </Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: {
          start: {
            title: "Welcome back to Sprout",
            subtitle: "Sign in to care for your garden",
          },
        },
        signUp: {
          start: {
            title: "Join Sprout",
            subtitle: "Start your personalised plant care journey",
          },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <ClerkTokenProvider />
        <UnauthorizedRedirectHandler />
        <TooltipProvider>
          <AppRouter />
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes />
    </WouterRouter>
  );
}

export default App;
