import { useState } from 'react';
import { AppShell } from './components/AppShell';
import { InTaiLieu } from './components/InTaiLieu';
import { NhapTepDiem } from './components/NhapTepDiem';
import { ResourceScreen } from './components/ResourceScreen';
import { TongQuan } from './components/TongQuan';
import { findScreen, visibleSections } from './utils/navigation';
import { LoginScreen } from './components/LoginScreen';
import { BaoCaoDssModule } from './components/modules/BaoCaoDssModule';
import { DanhMucModule } from './components/modules/DanhMucModule';
import { HoSoModule } from './components/modules/HoSoModule';
import { NhapHocModule } from './components/modules/NhapHocModule';
import { QuanTriModule } from './components/modules/QuanTriModule';
import { XetTuyenModule } from './components/modules/XetTuyenModule';
import { useAdmissionStore } from './hooks/useAdmissionStore';
import { ROLE_PERMISSIONS } from './utils/rbac';

const SCREEN_KEY = 'mta_tsqs_screen_v2';

export default function App() {
  const store = useAdmissionStore();
  const currentUser = store.currentUser;

  const [screen, setScreen] = useState(() => sessionStorage.getItem(SCREEN_KEY) ?? 'tong_quan');
  const selectScreen = (id: string) => {
    sessionStorage.setItem(SCREEN_KEY, id);
    setScreen(id);
  };

  if (store.session && !currentUser) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-sm text-[#475569]">
        <p>{store.toast?.message ?? 'Đang tải dữ liệu từ máy chủ…'}</p>
        <button type="button" onClick={store.logout} className="underline cursor-pointer">
          Quay lại đăng nhập
        </button>
      </div>
    );
  }

  if (!currentUser || !store.session) {
    return (
      <LoginScreen
        users={store.demoUsers}
        lockState={store.lockState}
        onLogin={async (username, password, usePkiToken, pkiSerial) => {
          const result = await store.login(username, password, usePkiToken, pkiSerial);
          if (result.ok) selectScreen('tong_quan');
          return result;
        }}
        onUnlockDemo={store.unlockLoginForDemo}
      />
    );
  }

  const permissions = ROLE_PERMISSIONS[currentUser.MaNhom];
  const sections = visibleSections(currentUser.MaNhom);
  const active = findScreen(sections, screen);
  const module = active.module;

  return (
    <AppShell
      currentUser={currentUser}
      usedPkiToken={store.session.usedPkiToken}
      sections={sections}
      activeScreen={active.id}
      onSelectScreen={selectScreen}
      onLogout={store.logout}
      onExportBackup={store.exportBackupJson}
      toast={store.toast}
      onClearToast={store.clearToast}
    >
      {active.id === 'tong_quan' && <TongQuan db={store.db} sections={sections} onSelect={selectScreen} role={currentUser.MaNhom} />}

      {active.print && (
        <InTaiLieu
          db={store.db}
          officerName={currentUser.HoTen}
          role={currentUser.MaNhom}
          onError={store.fail}
          onDone={(message) => store.notify('success', message)}
        />
      )}

      {active.upload && (
        <NhapTepDiem
          db={store.db}
          onChanged={store.reload}
          onError={store.fail}
          onDone={(message) => store.notify('success', message)}
        />
      )}

      {active.resource && (
        <ResourceScreen
          key={active.id}
          name={active.resource}
          onChanged={store.reload}
          onError={store.fail}
          onDone={(message) => store.notify('success', message)}
        />
      )}

      {module === 'danh_muc' && (
        <DanhMucModule
          db={store.db}
          permissions={permissions}
          onAddNganh={store.addNganh}
          onAddDotTS={store.addDotTS}
          onUpdateDotStatus={store.updateDotStatus}
          onAddDonVi={store.addDonVi}
          onUpsertChiTieu={store.upsertChiTieu}
          onUpsertKeHoach={store.upsertKeHoach}
        />
      )}

      {module === 'ho_so' && (
        <HoSoModule
          db={store.db}
          permissions={permissions}
          officerName={currentUser.HoTen}
          onReceiveSingle={store.receiveSingleApplication}
          onReceiveBatch={store.receiveBatchApplications}
          onUpdateStatus={store.updateApplicationStatus}
        />
      )}

      {module === 'xet_tuyen' && (
        <XetTuyenModule
          db={store.db}
          cutoffPlans={store.cutoffPlans}
          permissions={permissions}
          onSaveCutoffPlan={store.saveCutoffPlanSlot}
          onApproveCutoffPlan={store.approveCutoffPlan}
        />
      )}

      {module === 'nhap_hoc' && (
        <NhapHocModule
          db={store.db}
          permissions={permissions}
          onUpdateNhapHoc={store.updateNhapHoc}
        />
      )}

      {module === 'bao_cao' && <BaoCaoDssModule db={store.db} />}

      {module === 'quan_tri' && (
        <QuanTriModule
          db={store.db}
          currentMaND={currentUser.MaND}
          chainCheck={store.auditCheck}
          onAddUser={store.addUser}
          onUpdateUser={store.updateUserRoleOrStatus}
        />
      )}
    </AppShell>
  );
}
