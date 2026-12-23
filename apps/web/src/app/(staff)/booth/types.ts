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
  free_with_vehicle: boolean;
  status: string;
  traveler_id: string | null;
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
  services?: { name: string; quantity: number; plate_number: string | null; price: number }[];
}

export interface ScanResponse {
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
