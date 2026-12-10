import { useCallback, useEffect, useState } from 'react';
import { initData, useSignal } from '@telegram-apps/sdk-react';
import { useTranslation } from 'react-i18next';
import { Car, CheckCircle2, Circle, Info, MapPin, CalendarClock, Pencil, PencilOff, Search, StopCircle, PlayCircle, X, Check, Loader2, RefreshCw, User } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { UpdateInfoModal, type VehicleInfo } from '@/components/UpdateInfoModal';
import { callLinkProps } from '@/telegram/callLink';
import { getMe } from '@/lib/me';
import {
  findActiveVehicle,
  getVehicleList,
  setActiveVehicle,
  startVehicleService,
  trackVehicle,
  stopVehicleService,
  hasContactRole,
  hasContactRoleName,
  VehicleContactRole,
  type Vehicle as ApiVehicle,
} from '@/lib/vehicles';

interface Driver {
  /** Contact `uid`. */
  id: string;
  name: string;
  /** Null when there is none, or when the current user may not see it. */
  phone: string | null;
}

interface Vehicle {
  /** Backend `uid`. */
  id: string;
  unit: string;
  plateNumber: string;
  vin: string;
  /** Calendar date "YYYY-MM-DD", or null when the backend has none. */
  registrationEndDate: string | null;
  coiEndDate: string | null;
  serviceStatus: boolean;
  /** Address from the backend; the Track modal can change it locally. */
  location?: string;
  /** Backend `onRouteTill` (ISO date-time); the Track modal can change it locally. */
  availableAt?: string;
  /** Contacts with the driver role, main contact first. */
  drivers: Driver[];
  /** Whether the current user may see driver phones (owner or dispatcher of this vehicle). */
  showDriverPhones: boolean;
}

/** "2026-05-21T00:00:00.000Z" → "2026-05-21". */
function toDateOnly(iso: string | null): string | null {
  return iso ? iso.slice(0, 10) : null;
}

/**
 * Driver phones are shown only to the vehicle's owner or dispatcher.
 * `myPersonId` is the current user's person `uid` (null when unknown).
 */
function canSeeDriverPhones(v: ApiVehicle, myPersonId: string | null): boolean {
  if (!myPersonId) return false;
  return (v.contacts ?? []).some(
    c => c.personId === myPersonId && (hasContactRole(c, VehicleContactRole.Owner) || hasContactRoleName(c, 'owner', 'dispatcher')),
  );
}

function toCardVehicle(v: ApiVehicle, myPersonId: string | null): Vehicle {
  const showPhones = canSeeDriverPhones(v, myPersonId);
  return {
    id: v.uid,
    unit: v.unit,
    plateNumber: v.plateNumber,
    vin: v.vinNumber,
    registrationEndDate: toDateOnly(v.registrationExpiresAt),
    coiEndDate: toDateOnly(v.coiExpiresAt),
    serviceStatus: v.isInService,
    location: v.location?.formattedAddress || undefined,
    availableAt: v.onRouteTill ?? undefined,
    showDriverPhones: showPhones,
    drivers: (v.contacts ?? [])
      .filter(c => hasContactRole(c, VehicleContactRole.Driver))
      .sort((a, b) => Number(b.isMain) - Number(a.isMain))
      .map(c => ({ id: c.uid, name: c.person.name, phone: showPhones ? c.person.phone : null })),
  };
}

// Dates are calendar days ("YYYY-MM-DD", parsed as UTC midnight), so format
// and compare them in UTC; local time would shift them a day west of UTC.
/** Edit mode (pencil in the Vehicles header) is hidden for now; set to true to bring it back. */
const SHOW_EDIT_MODE = false;

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

/** "Available from" in local time; the year is shown only when it isn't the current one. */
function formatAvailableAt(iso: string) {
  const date = new Date(iso);
  return date.toLocaleString('en-US', {
    ...(date.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }),
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isExpired(dateStr: string | null) {
  return dateStr != null && dateStr < new Date().toISOString().slice(0, 10);
}

function InlineDateField({
  value,
  expired,
  editMode,
  onChange,
}: {
  value: string | null;
  expired: boolean;
  editMode: boolean;
  onChange: (v: string) => void;
}) {
  const [editing, setEditing] = useState(false);

  if (editMode && editing) {
    return (
      <input
        // eslint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
        type="date"
        defaultValue={value ?? undefined}
        min={new Date().toISOString().split('T')[0]}
        onBlur={e => {
          if (e.target.value) onChange(e.target.value);
          setEditing(false);
        }}
        onKeyDown={e => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') setEditing(false);
        }}
        className="rounded border bg-background px-1 py-0.5 text-xs shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
      />
    );
  }

  return (
    <span
      onClick={() => editMode && setEditing(true)}
      className={[
        expired ? 'text-destructive font-medium' : '',
        editMode ? 'cursor-pointer underline decoration-dashed underline-offset-2 hover:opacity-70' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {value ? formatDate(value) : '—'}
    </span>
  );
}

function VehicleCard({
  vehicle,
  isActive,
  editMode,
  onActivate,
  activatePending,
  activateFailed,
  onUpdateInfo,
  onToggleService,
  servicePending,
  serviceFailed,
  onUpdateDate,
}: {
  vehicle: Vehicle;
  isActive: boolean;
  editMode: boolean;
  onActivate: () => void;
  activatePending: boolean;
  activateFailed: boolean;
  onUpdateInfo: () => void;
  onToggleService: () => void;
  servicePending: boolean;
  serviceFailed: boolean;
  onUpdateDate: (id: string, field: 'registrationEndDate' | 'coiEndDate', value: string) => void;
}) {
  const { t } = useTranslation();
  const regExpired = isExpired(vehicle.registrationEndDate);
  const coiExpired = isExpired(vehicle.coiEndDate);

  return (
    <div className={`space-y-2 py-4 rounded-lg transition-colors px-2 -mx-2 ${isActive ? 'bg-secondary/50' : ''}`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Car className={`size-4 ${isActive ? 'text-primary' : 'text-muted-foreground'}`} />
          <span className={`font-medium ${isActive ? 'text-primary' : ''}`}>{vehicle.unit}</span>
          {isActive ? (
            <Badge variant="default" className="text-xs p-1">
              <CheckCircle2 className="size-3" />
            </Badge>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              className="h-6 w-6 p-0 text-muted-foreground hover:text-primary cursor-pointer"
              disabled={activatePending}
              onClick={onActivate}
              title={t('home.setActive')}
            >
              {activatePending ? <Loader2 className="size-3 animate-spin" /> : <Circle className="size-3" />}
            </Button>
          )}
        </div>
        <Badge variant="outline">{vehicle.plateNumber}</Badge>
      </div>

      <div className="text-muted-foreground grid grid-cols-1 gap-1 pl-6 text-xs">
        <div className="flex justify-between">
          <span>{t('home.vin')}</span>
          <span className="font-mono">{vehicle.vin || '—'}</span>
        </div>

        <div className="flex justify-between items-center">
          <span>{t('home.service')}</span>
          {vehicle.serviceStatus ? (
            <Check className="size-3.5 text-green-600 dark:text-green-400" />
          ) : (
            <X className="size-3.5 text-destructive" />
          )}
        </div>

        <div className="flex justify-between items-center">
          <span>{t('home.registrationEnds')}</span>
          <InlineDateField
            value={vehicle.registrationEndDate}
            expired={regExpired}
            editMode={editMode}
            onChange={v => onUpdateDate(vehicle.id, 'registrationEndDate', v)}
          />
        </div>

        <div className="flex justify-between items-center">
          <span>{t('home.coiEnds')}</span>
          <InlineDateField
            value={vehicle.coiEndDate}
            expired={coiExpired}
            editMode={editMode}
            onChange={v => onUpdateDate(vehicle.id, 'coiEndDate', v)}
          />
        </div>

        {vehicle.location && (
          <div className="flex justify-between gap-2">
            <span className="flex items-center gap-1 shrink-0">
              <MapPin className="size-3" />
              {t('home.location')}
            </span>
            <span className="max-w-[60%] truncate text-right">{vehicle.location}</span>
          </div>
        )}

        {vehicle.availableAt && new Date(vehicle.availableAt) > new Date() && (
          <div className="flex justify-between gap-2">
            <span className="flex items-center gap-1 shrink-0">
              <CalendarClock className="size-3" />
              {t('home.availableFrom')}
            </span>
            <span>
              {formatAvailableAt(vehicle.availableAt)}
            </span>
          </div>
        )}

        {vehicle.drivers.map(driver => (
          <div key={driver.id} className="flex justify-between gap-2">
            <span className="flex items-center gap-1 min-w-0" title={t('home.driver')}>
              <User className="size-3 shrink-0" />
              <span className="truncate">{driver.name}</span>
            </span>
            {vehicle.showDriverPhones &&
              (driver.phone ? (
                <a {...callLinkProps(driver.phone)} className="text-primary shrink-0 whitespace-nowrap">
                  {driver.phone}
                </a>
              ) : (
                <span>—</span>
              ))}
          </div>
        ))}
      </div>

      <div className="pl-6 pt-2" onClick={e => e.stopPropagation()}>
        <p className="text-muted-foreground mb-2 text-xs">{t('home.quickActions')}</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5 cursor-pointer" onClick={onUpdateInfo}>
            <Info className="size-3" />
            {t('home.track')}
          </Button>
          {vehicle.serviceStatus ? (
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs gap-1.5 cursor-pointer border-red-500 text-red-500"
              disabled={servicePending}
              onClick={onToggleService}
            >
              {servicePending ? <Loader2 className="size-3 animate-spin" /> : <StopCircle className="size-3" />}
              {t('home.stopService')}
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs gap-1.5 cursor-pointer border-green-600 text-green-600 dark:border-green-400 dark:text-green-400"
              disabled={servicePending}
              onClick={onToggleService}
            >
              {servicePending ? <Loader2 className="size-3 animate-spin" /> : <PlayCircle className="size-3" />}
              {t('home.startService')}
            </Button>
          )}
        </div>
        {serviceFailed && <p className="text-destructive mt-2 text-xs">{t('home.serviceChangeFailed')}</p>}
        {activateFailed && <p className="text-destructive mt-2 text-xs">{t('home.setActiveFailed')}</p>}
      </div>
    </div>
  );
}

export function HomePage() {
  const { t } = useTranslation();
  useSignal(initData.user);
  const [activeVehicleId, setActiveVehicleId] = useState<string | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  /** True once the list has loaded at least once; later reloads keep it on screen. */
  const [loaded, setLoaded] = useState(false);
  const [search, setSearch] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [updateInfoVehicleId, setUpdateInfoVehicleId] = useState<string | null>(null);
  const [servicePendingIds, setServicePendingIds] = useState<ReadonlySet<string>>(new Set());
  const [serviceFailedId, setServiceFailedId] = useState<string | null>(null);
  const [activatePendingId, setActivatePendingId] = useState<string | null>(null);
  const [activateFailedId, setActivateFailedId] = useState<string | null>(null);

  function handleActivate(id: string) {
    setActivatePendingId(id);
    setActivateFailedId(null);
    setActiveVehicle(id)
      .then(() => setActiveVehicleId(id))
      .catch(err => {
        console.error('[api] active-vehicle-set failed', err);
        setActivateFailedId(id);
      })
      .finally(() => setActivatePendingId(prev => (prev === id ? null : prev)));
  }

  function handleToggleService(vehicle: Vehicle) {
    const { id } = vehicle;
    const start = !vehicle.serviceStatus;
    setServicePendingIds(prev => new Set(prev).add(id));
    setServiceFailedId(prev => (prev === id ? null : prev));
    (start ? startVehicleService : stopVehicleService)(id)
      .then(() => {
        setVehicles(prev => prev.map(v => (v.id === id ? { ...v, serviceStatus: start } : v)));
      })
      .catch(err => {
        console.error(`[api] vehicle-service-${start ? 'start' : 'stop'} failed`, err);
        setServiceFailedId(id);
      })
      .finally(() => {
        setServicePendingIds(prev => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      });
  }

  const loadVehicles = useCallback((signal?: AbortSignal) => {
    setLoading(true);
    setLoadError(false);
    // If active-vehicle-find fails, still show the list and keep the current selection.
    const active = findActiveVehicle({ signal }).catch(err => {
      if (!signal?.aborted) console.error('[api] active-vehicle-find failed', err);
      return undefined;
    });
    // Without the current user, driver phones stay hidden; the list still loads.
    const me = getMe().catch(err => {
      console.error('[api] me failed', err);
      return null;
    });
    Promise.all([getVehicleList({ signal }), active, me])
      .then(([list, activeVehicle, currentUser]) => {
        if (signal?.aborted) return;
        const myPersonId = currentUser?.person?.uid ?? null;
        setVehicles(list.map(v => toCardVehicle(v, myPersonId)));
        setLoaded(true);
        if (activeVehicle !== undefined) setActiveVehicleId(activeVehicle?.vehicleId ?? null);
      })
      .catch(err => {
        if (signal?.aborted) return;
        console.error('[api] vehicle-list failed', err);
        setLoadError(true);
      })
      .finally(() => {
        if (!signal?.aborted) setLoading(false);
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadVehicles(controller.signal);
    return () => controller.abort();
  }, [loadVehicles]);

  const query = search.trim().toLowerCase();
  const matchingVehicles = query
    ? vehicles.filter(
        v => v.unit.toLowerCase().includes(query) || v.plateNumber.toLowerCase().includes(query) || v.vin.toLowerCase().includes(query),
      )
    : vehicles;
  // Active vehicle always on top; the rest keep their order.
  const filteredVehicles = [
    ...matchingVehicles.filter(v => v.id === activeVehicleId),
    ...matchingVehicles.filter(v => v.id !== activeVehicleId),
  ];

  const updateInfoVehicle = updateInfoVehicleId ? vehicles.find(v => v.id === updateInfoVehicleId) : null;

  async function handleUpdateInfoConfirm(info: VehicleInfo) {
    const id = updateInfoVehicleId;
    if (!id) return;
    // The backend puts the vehicle in service on track; reflect what it returns.
    const result = await trackVehicle(id, info.place.uid, info.availableAt);
    setVehicles(prev =>
      prev.map(v =>
        v.id === id
          ? {
              ...v,
              serviceStatus: result?.isInService ?? v.serviceStatus,
              location: result?.location?.formattedAddress || info.location,
              availableAt: result?.availableFrom ?? info.availableAt ?? v.availableAt,
            }
          : v,
      ),
    );
  }

  function handleUpdateDate(id: string, field: 'registrationEndDate' | 'coiEndDate', value: string) {
    setVehicles(prev => prev.map(v => (v.id === id ? { ...v, [field]: value } : v)));
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="space-y-3">
          <CardTitle className="flex items-center justify-between text-base">
            <div className="flex items-center gap-2">
              <Car className="size-4" />
              {t('home.vehicles')}
            </div>
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="ghost"
                className="h-7 w-7 p-0 cursor-pointer"
                disabled={loading}
                onClick={() => loadVehicles()}
                title={t('home.refresh')}
                aria-label={t('home.refresh')}
              >
                <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
              </Button>
              {SHOW_EDIT_MODE && (
                <Button
                  size="sm"
                  variant={editMode ? 'default' : 'ghost'}
                  className="h-7 w-7 p-0 cursor-pointer"
                  onClick={() => setEditMode(v => !v)}
                  title={editMode ? t('home.exitEditMode') : t('home.enterEditMode')}
                >
                  {editMode ? <PencilOff className="size-3.5" /> : <Pencil className="size-3.5" />}
                </Button>
              )}
            </div>
          </CardTitle>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={t('home.searchVehicles')}
              className="w-full rounded-md border bg-background pl-8 pr-8 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {loaded && loadError && (
            <p className="text-destructive mb-2 text-xs">{t('home.loadVehiclesFailed')}</p>
          )}
          {!loaded && loading ? (
            <p className="text-muted-foreground flex items-center gap-2 text-sm">
              <Loader2 className="size-4 animate-spin" />
              {t('home.loadingVehicles')}
            </p>
          ) : !loaded && loadError ? (
            <div className="flex items-center justify-between gap-2">
              <p className="text-destructive text-sm">{t('home.loadVehiclesFailed')}</p>
              <Button size="sm" variant="outline" className="h-8 text-xs cursor-pointer" onClick={() => loadVehicles()}>
                {t('home.retry')}
              </Button>
            </div>
          ) : filteredVehicles.length === 0 ? (
            <p className="text-muted-foreground text-sm">{search ? t('home.noVehiclesFound') : t('home.noVehicles')}</p>
          ) : (
            filteredVehicles.map((vehicle, index) => (
              <div key={vehicle.id}>
                {index > 0 && <Separator />}
                <VehicleCard
                  vehicle={vehicle}
                  isActive={activeVehicleId === vehicle.id}
                  editMode={editMode}
                  onActivate={() => handleActivate(vehicle.id)}
                  activatePending={activatePendingId === vehicle.id}
                  activateFailed={activateFailedId === vehicle.id}
                  onUpdateInfo={() => setUpdateInfoVehicleId(vehicle.id)}
                  onToggleService={() => handleToggleService(vehicle)}
                  servicePending={servicePendingIds.has(vehicle.id)}
                  serviceFailed={serviceFailedId === vehicle.id}
                  onUpdateDate={handleUpdateDate}
                />
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {updateInfoVehicle && (
        <UpdateInfoModal
          open={!!updateInfoVehicleId}
          onOpenChange={open => {
            if (!open) setUpdateInfoVehicleId(null);
          }}
          vehicleUnit={updateInfoVehicle.unit}
          onConfirm={handleUpdateInfoConfirm}
        />
      )}
    </div>
  );
}
