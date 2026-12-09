import { useCallback, useEffect, useState } from 'react';
import { ApiError, api } from './api/client';
import { AppShell, type ActiveRoute } from './components/AppShell';
import { CreatePocketModal } from './components/CreatePocketModal';
import { ModalDialog } from './components/ModalDialog';
import { QrScannerModal } from './components/QrScannerModal';
import { HomeScreen } from './screens/HomeScreen';
import { WalletScreen } from './screens/WalletScreen';
import { PocketDetailScreen } from './screens/PocketDetailScreen';
import { PaymentPlaygroundScreen } from './screens/PaymentPlaygroundScreen';
import { InsightsScreen } from './screens/InsightsScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { LoginScreen } from './screens/LoginScreen';
import type {
  BudgetCycle,
  HomeData,
  MerchantCategory,
  Pocket,
  ScannedPayeePreset,
  SessionAccountHint,
  Transaction,
} from './types/pocketpay';

export function App() {
  const [route, setRoute] = useState<ActiveRoute>('home');
  const [homeData, setHomeData] = useState<HomeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loggedOut, setLoggedOut] = useState(false);
  const [accountHint, setAccountHint] = useState<SessionAccountHint | null>(null);
  const [savedAccounts, setSavedAccounts] = useState<SessionAccountHint[]>([]);

  const [selectedPocketId, setSelectedPocketId] = useState<string | null>(null);
  const [pocketDetail, setPocketDetail] = useState<{ pocket: Pocket; transactions: Transaction[] } | null>(null);
  const [payPreset, setPayPreset] = useState<ScannedPayeePreset | null>(null);

  const [createPocketOpen, setCreatePocketOpen] = useState(false);
  const [pocketInfoOpen, setPocketInfoOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [flashlightOn, setFlashlightOn] = useState(false);

  const refreshHome = useCallback(async () => {
    try {
      const data = await api.getHome();
      setHomeData(data);
      setLoggedOut(false);
      setLoadError(null);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.code === 'LOGGED_OUT')) {
        const status = await api.getAuthStatus().catch(() => null);
        if (status) {
          setAccountHint(status.accountHint);
          setSavedAccounts(status.accounts ?? []);
        }
        setHomeData(null);
        setLoggedOut(true);
        setLoadError(null);
        return;
      }
      setLoadError(err instanceof Error ? err.message : 'Unable to reach Pennyvise UPI API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshHome();
  }, [refreshHome]);

  const openPocketDetail = async (pocketId: string) => {
    setSelectedPocketId(pocketId);
    setRoute('pocket-detail');
    try {
      const detail = await api.getPocketDetail(pocketId);
      setPocketDetail(detail);
    } catch {
      await refreshHome();
    }
  };

  if (loading && !homeData) {
    return (
      <div className="min-h-screen bg-dark-surface text-dark-on-surface flex items-center justify-center font-body">
        <div className="text-center flex flex-col gap-2">
          <span className="font-headline text-headline-md text-dark-primary">Pennyvise UPI</span>
          <span className="text-body-md text-dark-on-surface-variant">Loading your pockets…</span>
        </div>
      </div>
    );
  }

  if (loadError && !homeData) {
    return (
      <div className="min-h-screen bg-dark-surface text-dark-on-surface flex items-center justify-center p-page-margin">
        <div className="max-w-[360px] w-full rounded-xl bg-dark-surface-container-lowest border border-dark-outline-variant p-gutter-xl flex flex-col gap-gutter-md text-center">
          <h1 className="font-headline text-headline-md text-dark-error">Backend Unavailable</h1>
          <p className="font-body text-body-md text-dark-on-surface-variant">{loadError}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              refreshHome();
            }}
            className="py-gutter-sm px-gutter-lg rounded-full bg-dark-primary text-dark-on-primary font-label text-label-lg"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (loggedOut) {
    return (
      <LoginScreen
        accountHint={accountHint}
        accounts={savedAccounts}
        onLogin={async (input) => {
          await api.login(input);
          setLoading(true);
          setRoute('home');
          await refreshHome();
        }}
        onRegister={async (input) => {
          await api.registerAccount(input);
          setLoading(true);
          setRoute('home');
          await refreshHome();
        }}
      />
    );
  }

  if (!homeData) return null;

  if (route === 'pocket-detail' && selectedPocketId) {
    const fallbackPocket = homeData.pockets.find((p) => p.id === selectedPocketId) ?? homeData.pockets[0];
    const activePocket = pocketDetail?.pocket.id === selectedPocketId ? pocketDetail.pocket : fallbackPocket;
    const activeTx = pocketDetail?.pocket.id === selectedPocketId ? pocketDetail.transactions : [];

    if (activePocket) {
      return (
        <PocketDetailScreen
          pocket={activePocket}
          transactions={activeTx}
          onBack={() => setRoute('wallet')}
          onLogExternalExpense={async (pocketId, input) => {
            await api.logExternalExpense(pocketId, input);
            const [detail] = await Promise.all([api.getPocketDetail(pocketId), refreshHome()]);
            setPocketDetail(detail);
          }}
          onUpdatePocket={async (pocketId, patch) => {
            await api.updatePocket(pocketId, patch);
            const [detail] = await Promise.all([api.getPocketDetail(pocketId), refreshHome()]);
            setPocketDetail(detail);
          }}
          onDeletePocket={async (pocketId) => {
            await api.deletePocket(pocketId);
            setPocketDetail(null);
            setSelectedPocketId(null);
            await refreshHome();
            setRoute('wallet');
          }}
        />
      );
    }
  }

  if (route === 'pay') {
    return (
      <PaymentPlaygroundScreen
        pockets={homeData.pockets}
        hasPaymentPin={homeData.user.hasPaymentPin}
        initialPreset={payPreset}
        onBackHome={async () => {
          setPayPreset(null);
          await refreshHome();
          setRoute('home');
        }}
        onSetupPin={async (newPin) => {
          await api.setOrChangePaymentPin({ newPin });
          await refreshHome();
        }}
        onExecutePayment={async (input) => {
          const res = await api.executePayment(input);
          await refreshHome();
          return res;
        }}
      />
    );
  }

  return (
    <AppShell
      route={route}
      onNavigate={(next) => {
        if (next === 'pay') setPayPreset(null);
        setRoute(next);
      }}
      userName={homeData.user.fullName}
      combinedPocketBalance={homeData.combinedPocketBalance}
      variant={route === 'wallet' ? 'wallet' : 'default'}
      onOpenPocketInfo={() => setPocketInfoOpen(true)}
    >
      {route === 'home' && (
        <HomeScreen
          data={homeData}
          flashlightOn={flashlightOn}
          onToggleFlashlight={() => setFlashlightOn((v) => !v)}
          onOpenScanner={() => setScannerOpen(true)}
          onOpenPocket={openPocketDetail}
        />
      )}

      {route === 'wallet' && (
        <WalletScreen
          pockets={homeData.pockets}
          combinedPocketBalance={homeData.combinedPocketBalance}
          totalAllocatedLimit={homeData.totalAllocatedLimit}
          onOpenPocket={openPocketDetail}
          onOpenCreatePocket={() => setCreatePocketOpen(true)}
        />
      )}

      {route === 'insights' && <InsightsScreen />}

      {route === 'profile' && (
        <ProfileScreen
          user={homeData.user}
          onUpdateProfile={async (patch: Partial<{
            fullName: string;
            phoneNumber: string;
            email: string;
            upiHandle: string;
            defaultCycle: BudgetCycle;
            budgetAlertsEnabled: boolean;
            emailReportsEnabled: boolean;
          }>) => {
            await api.updateProfile(patch);
            await refreshHome();
          }}
          onSavePaymentPin={async (input) => {
            await api.setOrChangePaymentPin(input);
            await refreshHome();
          }}
          onOpenInsightsReports={() => setRoute('insights')}
          onLogout={async () => {
            const status = await api.logout();
            setAccountHint(status.accountHint);
            setSavedAccounts(status.accounts ?? []);
            setScannerOpen(false);
            setCreatePocketOpen(false);
            setPocketInfoOpen(false);
            setPocketDetail(null);
            setSelectedPocketId(null);
            setPayPreset(null);
            setHomeData(null);
            setRoute('home');
            setLoggedOut(true);
          }}
        />
      )}

      <CreatePocketModal
        open={createPocketOpen}
        onClose={() => setCreatePocketOpen(false)}
        defaultCycle={homeData.user.defaultCycle}
        onSubmit={async (input) => {
          await api.createPocket(input);
          await refreshHome();
        }}
      />

      <ModalDialog
        open={pocketInfoOpen}
        onClose={() => setPocketInfoOpen(false)}
        titleId="virtual-pockets-info"
        title="How Virtual Pockets Work"
        variant="center"
      >
        <p className="font-body text-body-md text-dark-on-surface-variant">
          Your money isn&apos;t physically locked into separate accounts — it stays in your main wallet. Pockets act as weekly or monthly spending limits so every UPI payment or logged cash expense shows what&apos;s left in that category.
        </p>
      </ModalDialog>

      <QrScannerModal
        open={scannerOpen}
        initialFlashlightOn={flashlightOn}
        onFlashlightChange={setFlashlightOn}
        onClose={() => setScannerOpen(false)}
        onScanned={(preset) => {
          setPayPreset(preset);
          setRoute('pay');
        }}
        onManualPay={() => {
          setPayPreset(null);
          setRoute('pay');
        }}
      />
    </AppShell>
  );
}

export default App;
