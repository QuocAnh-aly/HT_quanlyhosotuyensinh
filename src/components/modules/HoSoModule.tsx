import React, { useState } from 'react';
import { ClipboardCheck, FileInput } from 'lucide-react';
import type { ReceivedApplicationSummary } from '../../hooks/useAdmissionStore';
import type { DatabaseState, TrangThaiHoSo } from '../../types/schema';
import type { IntakeCandidateDraft } from '../../utils/intakeValidation';
import type { RolePermissions } from '../../utils/rbac';
import { TheoDoiHoSoView } from './hoso/TheoDoiHoSoView';
import { TiepNhanHoSoView } from './hoso/TiepNhanHoSoView';

interface HoSoModuleProps {
  db: DatabaseState;
  permissions: RolePermissions;
  officerName: string;
  onReceiveSingle: (
    draft: IntakeCandidateDraft
  ) => Promise<{ ok: boolean; error?: string; received?: ReceivedApplicationSummary }>;
  onReceiveBatch: (
    drafts: IntakeCandidateDraft[],
    batchFileName: string
  ) => Promise<ReceivedApplicationSummary[]>;
  onUpdateStatus: (
    maHS: string,
    nextStatus: TrangThaiHoSo,
    ghiChu: string,
    updatedScore?: number
  ) => Promise<boolean>;
}

type HoSoSubScreen = 'TIEP_NHAN' | 'THEO_DOI';

export function HoSoModule({
  db,
  permissions,
  officerName,
  onReceiveSingle,
  onReceiveBatch,
  onUpdateStatus,
}: HoSoModuleProps) {
  const [subScreen, setSubScreen] = useState<HoSoSubScreen>(
    permissions.canReceiveApplication ? 'TIEP_NHAN' : 'THEO_DOI'
  );
  const [focusMaHS, setFocusMaHS] = useState<string | null>(null);

  return (
    <div className="space-y-5">
      {/* Module Title & 2-Screen Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A]">Hồ sơ sơ tuyển</h2>
        </div>

        <div
          role="tablist"
          aria-label="Màn hình Hồ sơ sơ tuyển"
          className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-xl self-start lg:self-auto"
        >
          <button
            role="tab"
            aria-selected={subScreen === 'TIEP_NHAN'}
            type="button"
            onClick={() => setSubScreen('TIEP_NHAN')}
            className={`px-3.5 py-2 text-xs font-medium rounded flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subScreen === 'TIEP_NHAN'
                ? 'bg-white text-[#0F766E] font-semibold shadow-xs'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <FileInput className="w-3.5 h-3.5" />
            <span>Tiếp nhận hồ sơ sơ tuyển</span>
          </button>
          <button
            role="tab"
            aria-selected={subScreen === 'THEO_DOI'}
            type="button"
            onClick={() => setSubScreen('THEO_DOI')}
            className={`px-3.5 py-2 text-xs font-medium rounded flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subScreen === 'THEO_DOI'
                ? 'bg-white text-[#0F766E] font-semibold shadow-xs'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>Theo dõi hồ sơ ({db.HOSO.length})</span>
          </button>
        </div>
      </div>

      {subScreen === 'TIEP_NHAN' ? (
        <TiepNhanHoSoView
          db={db}
          officerName={officerName}
          canReceive={permissions.canReceiveApplication}
          onReceiveSingle={onReceiveSingle}
          onReceiveBatch={onReceiveBatch}
          onInspectCreated={(maHS) => {
            setFocusMaHS(maHS);
            setSubScreen('THEO_DOI');
          }}
        />
      ) : (
        <TheoDoiHoSoView
          db={db}
          permissions={permissions}
          officerName={officerName}
          initialSelectedMaHS={focusMaHS}
          onUpdateStatus={onUpdateStatus}
        />
      )}
    </div>
  );
}
