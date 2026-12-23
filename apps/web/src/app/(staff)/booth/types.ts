export interface ScanTicket {
  id: string;
  full_name: string;
  address: string;
  age: number;
  contact_number: string | null;
  class: string;
  discount: string;
  discount_code: string;
  fare: number;
  status: string;
  traveler_id: string | null;
  class_id: string;
  discount_type_id: string;
  edited: boolean;
  free_with_vehicle: boolean;
  discount_rejected: boolean;
  rejected_discount: string | null;
  id_photo_path: string | null;
  id_type: string | null;
}

export interface ScanResult {
  ok: boolean;
  reason?: string;
  message: string;
  action: "issue" | "board" | null;
  reservation?: {
    id: string;
    status: string;
    source: string;
    total: number;
    trip_id: string;
    departs_at: string;
    trip_status: string;
    payload_total_matches: boolean;
  };
  tickets?: ScanTicket[];
  services?: { id: string; service_rate_id: string; driver_ticket_id: string | null; name: string; quantity: number; plate_number: string | null; price: number }[];
}

/** What the edit form can pick from, for the scanned trip. */
export interface EditOptions {
  classes: { id: string; name: string; fare: number; seatsLeft: number }[];
  discounts: { id: string; name: string; percent: number }[];
  services: { id: string; name: string; price: number; freePassengers: number; needsPlate: boolean; needsDriver: boolean; active: boolean }[];
}

export interface ScanResponse {
  options?: EditOptions;
  result: ScanResult | null;
  photos: Record<string, string>;
  trip?: string;
  error?: string;
}

export interface WalkInResponse {
  error?: string;
  reservationId?: string;
  total?: number;
  passengers?: number;
}
