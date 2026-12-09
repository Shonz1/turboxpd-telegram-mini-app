import { useEffect, useState } from "react";
import { MapPin, CalendarClock, LocateFixed, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from "@/components/ui/dialog";
import { findLocationByCoords, searchLocations } from "@/lib/locations";
import type { VehicleLocation } from "@/lib/vehicles";

export interface VehicleInfo {
  /** Human-readable address of the picked location. */
  location: string;
  /** The picked backend location (from search or current position). */
  place: VehicleLocation;
  /** ISO date-time, when the user set one. */
  availableAt?: string;
}

interface UpdateInfoModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vehicleUnit: string;
  /** Saves the info; the modal closes when it resolves and shows an error when it rejects. */
  onConfirm: (info: VehicleInfo) => Promise<void>;
}

/** Wait this long after the last keystroke before searching. */
const SEARCH_DEBOUNCE_MS = 350;
const MIN_QUERY_LENGTH = 2;

export function UpdateInfoModal({
  open,
  onOpenChange,
  vehicleUnit,
  onConfirm,
}: UpdateInfoModalProps) {
  /** Text in the location field. */
  const [query, setQuery] = useState("");
  /** Location the user picked; Save needs one. */
  const [place, setPlace] = useState<VehicleLocation | null>(null);
  const [results, setResults] = useState<VehicleLocation[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);
  const [availableAt, setAvailableAt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState(false);

  const trimmed = query.trim();
  // Search only while the user is typing, not after a location was picked.
  const shouldSearch = !place && trimmed.length >= MIN_QUERY_LENGTH;

  useEffect(() => {
    if (!shouldSearch) {
      setResults([]);
      setSearching(false);
      setSearchError(false);
      return;
    }
    const controller = new AbortController();
    setSearching(true);
    setSearchError(false);
    const timer = setTimeout(() => {
      searchLocations(trimmed, { signal: controller.signal })
        .then((found) => {
          if (!controller.signal.aborted) setResults(found);
        })
        .catch((err) => {
          if (controller.signal.aborted) return;
          console.error("[api] location-search failed", err);
          setResults([]);
          setSearchError(true);
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [shouldSearch, trimmed]);

  function handleQueryChange(value: string) {
    setQuery(value);
    setPlace(null);
    setLocateError(null);
  }

  function pick(location: VehicleLocation) {
    setPlace(location);
    setQuery(location.formattedAddress);
    setResults([]);
  }

  function handleCurrentLocation() {
    if (!navigator.geolocation) {
      setLocateError("Location isn't available on this device.");
      return;
    }
    setLocating(true);
    setLocateError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        findLocationByCoords(pos.coords.latitude, pos.coords.longitude)
          .then((found) => {
            if (found) pick(found);
            else setLocateError("No address found for your position.");
          })
          .catch((err) => {
            console.error("[api] location-find-by-coords failed", err);
            setLocateError("Couldn't look up your position. Try again.");
          })
          .finally(() => setLocating(false));
      },
      () => {
        setLocateError("Couldn't get your position. Check location access.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  function handleConfirm() {
    if (!place) return;
    setSubmitting(true);
    setSaveError(false);
    onConfirm({
      location: place.formattedAddress,
      place,
      // datetime-local gives local time without a zone; send it as an ISO instant.
      availableAt: availableAt ? new Date(availableAt).toISOString() : undefined,
    })
      .then(() => onOpenChange(false))
      .catch((err) => {
        console.error("[api] vehicle-track failed", err);
        setSaveError(true);
      })
      .finally(() => setSubmitting(false));
  }

  const minDatetime = new Date().toISOString().slice(0, 16);
  const showResults = shouldSearch && !searching && !searchError;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <div className="flex items-center gap-2 mb-1">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10">
              <MapPin className="size-4 text-primary" />
            </span>
            <DialogTitle>Update Vehicle Info</DialogTitle>
          </div>
          <DialogDescription>
            {vehicleUnit} — Set the vehicle's location and next availability.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="vehicle-location"
              className="flex items-center gap-1.5 text-sm font-medium"
            >
              <MapPin className="size-4 text-muted-foreground" />
              Location
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  id="vehicle-location"
                  type="text"
                  autoComplete="off"
                  placeholder="Search address or city"
                  value={query}
                  onChange={(e) => handleQueryChange(e.target.value)}
                  className="w-full rounded-md border bg-background px-3 py-2 pr-8 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
                {searching && (
                  <Loader2 className="absolute right-2.5 top-1/2 -translate-y-1/2 size-3.5 animate-spin text-muted-foreground" />
                )}
              </div>
              <Button
                variant="outline"
                onClick={handleCurrentLocation}
                disabled={locating}
                className="shrink-0 gap-1.5 px-3 text-sm cursor-pointer h-auto py-2"
              >
                {locating ? <Loader2 className="size-3.5 animate-spin" /> : <LocateFixed className="size-3.5" />}
                {locating ? "Locating…" : "Current"}
              </Button>
            </div>

            {showResults && results.length > 0 && (
              <ul className="max-h-48 overflow-y-auto rounded-md border bg-background text-sm shadow-sm">
                {results.map((r) => (
                  <li key={r.uid}>
                    <button
                      type="button"
                      onClick={() => pick(r)}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-secondary cursor-pointer"
                    >
                      <MapPin className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="truncate">{r.formattedAddress}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {showResults && results.length === 0 && (
              <p className="text-muted-foreground text-xs">No locations found.</p>
            )}
            {searchError && <p className="text-destructive text-xs">Couldn't search locations. Try again.</p>}
            {locateError && <p className="text-destructive text-xs">{locateError}</p>}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="available-at"
              className="flex items-center gap-1.5 text-sm font-medium"
            >
              <CalendarClock className="size-4 text-muted-foreground" />
              Available From
              <span className="text-muted-foreground font-normal text-xs">(optional)</span>
            </label>
            <input
              id="available-at"
              type="datetime-local"
              value={availableAt}
              min={minDatetime}
              onChange={(e) => setAvailableAt(e.target.value)}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          {saveError && <p className="text-destructive text-xs">Couldn't save. Try again.</p>}

          <div className="flex gap-2 justify-end">
            <DialogClose asChild>
              <Button variant="outline" size="sm" disabled={submitting}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              size="sm"
              disabled={!place || submitting}
              onClick={handleConfirm}
            >
              {submitting ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
