import { callApi } from "@/lib/api";

/** ISO 8601 date-time string, e.g. "2026-05-21T00:00:00.000Z". */
type IsoDateTime = string;

/** Where a vehicle is. */
export interface VehicleLocation {
  uid: string;
  /** Human-readable address, e.g. "Chicago, IL 60666, USA". */
  formattedAddress: string;
  lat: number;
  lng: number;
}

/** Contact roles, as bit flags in `VehicleContact.roles`. */
export enum VehicleContactRole {
  Driver = 1,
  Owner = 2,
}

/**
 * Role names the backend sends in `VehicleContact.roleNames`.
 * "dispatcher" has no known bit in VehicleContactRole yet, so check it by name.
 */
export type VehicleContactRoleName = "driver" | "owner" | "dispatcher";

/** A person linked to a vehicle. */
export interface VehicleContact {
  uid: string;
  /** `uid` of the person (matches `Me["person"]["uid"]`). */
  personId: string;
  isMain: boolean;
  /** Bitmask of VehicleContactRole. */
  roles: number;
  roleNames: VehicleContactRoleName[];
  person: {
    uid: string;
    name: string;
    phone: string | null;
  };
}

/** True when the contact has the given role bit. */
export function hasContactRole(contact: VehicleContact, role: VehicleContactRole): boolean {
  return (contact.roles & role) !== 0;
}

/** True when the contact's `roleNames` include any of `names`. */
export function hasContactRoleName(contact: VehicleContact, ...names: VehicleContactRoleName[]): boolean {
  return contact.roleNames.some((name) => names.includes(name));
}

/** A vehicle as returned by the `vehicle-list` action. */
export interface Vehicle {
  _id: string;
  uid: string;
  companyId: string;
  unit: string;
  typeId: string;
  /** May be an empty string. */
  vinNumber: string;
  plateNumber: string;
  onHoldTill: IsoDateTime | null;
  isActive: boolean;
  isInService: boolean;
  hasTurboLogo: boolean;
  hasMmmLogo: boolean;
  registrationExpiresAt: IsoDateTime | null;
  coiExpiresAt: IsoDateTime | null;
  isTeam: boolean;
  comments: string | null;
  notes: string | null;
  /** May be an empty string. */
  companyName: string;
  length: number;
  width: number;
  height: number;
  doorWidth: number;
  doorHeight: number;
  capacity: number;
  locationId: string | null;
  /** When the vehicle is available again (shown as "Available from"). */
  onRouteTill: IsoDateTime | null;
  createdAt: IsoDateTime;
  createdBy: string;
  updatedAt: IsoDateTime | null;
  updatedBy: string | null;
  deletedAt: IsoDateTime | null;
  deletedBy: string | null;
  contacts: VehicleContact[];
  /** The location `locationId` points to; null/absent when there is none. */
  location?: VehicleLocation | null;
}

/** Vehicles of the current user: `POST /call` with `{ "action": "vehicle-list" }`. */
export function getVehicleList(options?: RequestInit): Promise<Vehicle[]> {
  return callApi<Vehicle[]>("vehicle-list", undefined, options);
}

/** The vehicle currently set as active for this chat. */
export interface ActiveVehicle {
  _id: string;
  id: string;
  chatId: string;
  companyId: string;
  /** `uid` of the active vehicle. */
  vehicleId: string;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime | null;
  /** The vehicle itself (comes without `contacts`). */
  vehicle?: Omit<Vehicle, "contacts">;
}

/**
 * Active vehicle for this chat: `POST /call` with `{ "action": "active-vehicle-find" }`.
 * Resolves with null when none is set.
 */
export async function findActiveVehicle(options?: RequestInit): Promise<ActiveVehicle | null> {
  return (await callApi<ActiveVehicle | null>("active-vehicle-find", undefined, options)) ?? null;
}

/** Sets the active vehicle for this chat. `vehicleId` is the vehicle's `uid`. */
export function setActiveVehicle(vehicleId: string): Promise<unknown> {
  return callApi("active-vehicle-set", { vehicleId });
}

/** What `vehicle-track` returns: the vehicle's state after tracking. */
export interface TrackVehicleResult {
  /** `uid` of the vehicle. */
  vehicleId: string;
  /** Tracking always puts the vehicle in service. */
  isInService: true;
  availableFrom: IsoDateTime;
  location: VehicleLocation;
}

/**
 * Records where a vehicle is and, optionally, when it is available:
 * `{ "action": "vehicle-track", "data": { vehicleId, locationId, availableFrom? } }`.
 * `vehicleId` is the vehicle's `uid`, `locationId` a location's `uid`,
 * `availableFrom` an ISO date-time (left out when not given).
 * The backend also puts the vehicle in service.
 */
export function trackVehicle(
  vehicleId: string,
  locationId: string,
  availableFrom?: IsoDateTime
): Promise<TrackVehicleResult> {
  return callApi<TrackVehicleResult>("vehicle-track", { vehicleId, locationId, availableFrom });
}

/** Puts a vehicle back in service. `vehicleId` is the vehicle's `uid`. */
export function startVehicleService(vehicleId: string): Promise<unknown> {
  return callApi("vehicle-service-start", { vehicleId });
}

/** Takes a vehicle out of service. `vehicleId` is the vehicle's `uid`. */
export function stopVehicleService(vehicleId: string): Promise<unknown> {
  return callApi("vehicle-service-stop", { vehicleId });
}
