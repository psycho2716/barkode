
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "accommodation_classes": {
                  Row: {
                    "company_id": string,"created_at": string,"id": string,"name": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id"?: string,"created_at"?: string,"id"?: string,"name": string,"sort_order"?: number
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"id"?: string,"name"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "accommodation_classes_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"branch_routes": {
                  Row: {
                    "branch_id": string,"route_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"route_id": string
                  }
                  Update: {
                    "branch_id"?: string,"route_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "branch_routes_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "company_branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "branch_routes_route_id_fkey"
      columns: ["route_id"]
isOneToOne: false
      referencedRelation: "routes"
      referencedColumns: ["id"]
    }
                  ]
                },"companies": {
                  Row: {
                    "address": string | null,"contact_email": string,"contact_phone": string | null,"created_at": string,"created_by": string | null,"id": string,"name": string,"registration_no": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"contact_email": string,"contact_phone"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"name": string,"registration_no"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"contact_email"?: string,"contact_phone"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"name"?: string,"registration_no"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"company_branches": {
                  Row: {
                    "active": boolean,"address": string | null,"company_id": string,"created_at": string,"id": string,"municipality": string,"municipality_code": string,"name": string,"phone": string | null,"province": string,"province_code": string,"updated_at": string,"zip_code": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"address"?: string | null,"company_id": string,"created_at"?: string,"id"?: string,"municipality": string,"municipality_code": string,"name": string,"phone"?: string | null,"province": string,"province_code": string,"updated_at"?: string,"zip_code": string
                  }
                  Update: {
                    "active"?: boolean,"address"?: string | null,"company_id"?: string,"created_at"?: string,"id"?: string,"municipality"?: string,"municipality_code"?: string,"name"?: string,"phone"?: string | null,"province"?: string,"province_code"?: string,"updated_at"?: string,"zip_code"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "company_branches_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"discount_types": {
                  Row: {
                    "code": string,"company_id": string,"id": string,"min_age": number | null,"name": string,"percent": number,"required_id_type": Database["public"]['Enums']["id_type"] | null,"requires_id": boolean,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"company_id"?: string,"id"?: string,"min_age"?: number | null,"name": string,"percent"?: number,"required_id_type"?: Database["public"]['Enums']["id_type"] | null,"requires_id"?: boolean,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"company_id"?: string,"id"?: string,"min_age"?: number | null,"name"?: string,"percent"?: number,"required_id_type"?: Database["public"]['Enums']["id_type"] | null,"requires_id"?: boolean,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "discount_types_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"fares": {
                  Row: {
                    "class_id": string,"id": string,"price_centavos": number,"route_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "class_id": string,"id"?: string,"price_centavos": number,"route_id": string,"updated_at"?: string
                  }
                  Update: {
                    "class_id"?: string,"id"?: string,"price_centavos"?: number,"route_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fares_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "accommodation_classes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fares_route_id_fkey"
      columns: ["route_id"]
isOneToOne: false
      referencedRelation: "routes"
      referencedColumns: ["id"]
    }
                  ]
                },"id_verifications": {
                  Row: {
                    "birth_date_on_id": string | null,"created_at": string,"id": string,"id_photo_path": string,"id_type": Database["public"]['Enums']["id_type"],"method": Database["public"]['Enums']["id_verification_method"],"name_on_id": string | null,"reason": string | null,"result": Database["public"]['Enums']["id_verification_result"],"reviewed_by": string | null,"traveler_id": string,"verified_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "birth_date_on_id"?: string | null,"created_at"?: string,"id"?: string,"id_photo_path": string,"id_type": Database["public"]['Enums']["id_type"],"method"?: Database["public"]['Enums']["id_verification_method"],"name_on_id"?: string | null,"reason"?: string | null,"result": Database["public"]['Enums']["id_verification_result"],"reviewed_by"?: string | null,"traveler_id": string,"verified_at"?: string | null
                  }
                  Update: {
                    "birth_date_on_id"?: string | null,"created_at"?: string,"id"?: string,"id_photo_path"?: string,"id_type"?: Database["public"]['Enums']["id_type"],"method"?: Database["public"]['Enums']["id_verification_method"],"name_on_id"?: string | null,"reason"?: string | null,"result"?: Database["public"]['Enums']["id_verification_result"],"reviewed_by"?: string | null,"traveler_id"?: string,"verified_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "id_verifications_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "id_verifications_traveler_id_fkey"
      columns: ["traveler_id"]
isOneToOne: false
      referencedRelation: "travelers"
      referencedColumns: ["id"]
    }
                  ]
                },"ports": {
                  Row: {
                    "city": string | null,"created_at": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city"?: string | null,"created_at"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "city"?: string | null,"created_at"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "company_id": string | null,"created_at": string,"full_name": string,"id": string,"mismatch_count": number,"phone": string | null,"role": Database["public"]['Enums']["user_role"],"suspended": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id"?: string | null,"created_at"?: string,"full_name"?: string,"id": string,"mismatch_count"?: number,"phone"?: string | null,"role"?: Database["public"]['Enums']["user_role"],"suspended"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "company_id"?: string | null,"created_at"?: string,"full_name"?: string,"id"?: string,"mismatch_count"?: number,"phone"?: string | null,"role"?: Database["public"]['Enums']["user_role"],"suspended"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"reservation_services": {
                  Row: {
                    "created_at": string,"driver_ticket_id": string | null,"id": string,"name": string,"plate_number": string | null,"price_centavos": number,"quantity": number,"reservation_id": string,"service_rate_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"driver_ticket_id"?: string | null,"id"?: string,"name": string,"plate_number"?: string | null,"price_centavos": number,"quantity"?: number,"reservation_id": string,"service_rate_id": string
                  }
                  Update: {
                    "created_at"?: string,"driver_ticket_id"?: string | null,"id"?: string,"name"?: string,"plate_number"?: string | null,"price_centavos"?: number,"quantity"?: number,"reservation_id"?: string,"service_rate_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reservation_services_reservation_id_fkey"
      columns: ["reservation_id"]
isOneToOne: false
      referencedRelation: "reservations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reservation_services_service_rate_id_fkey"
      columns: ["service_rate_id"]
isOneToOne: false
      referencedRelation: "service_rates"
      referencedColumns: ["id"]
    }
                  ]
                },"reservations": {
                  Row: {
                    "account_id": string | null,"company_id": string,"created_at": string,"created_by": string | null,"expires_at": string | null,"id": string,"refund_due_at": string | null,"refunded_at": string | null,"refunded_by": string | null,"source": Database["public"]['Enums']["reservation_source"],"status": Database["public"]['Enums']["reservation_status"],"total_centavos": number,"trip_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id"?: string | null,"company_id": string,"created_at"?: string,"created_by"?: string | null,"expires_at"?: string | null,"id"?: string,"refund_due_at"?: string | null,"refunded_at"?: string | null,"refunded_by"?: string | null,"source": Database["public"]['Enums']["reservation_source"],"status"?: Database["public"]['Enums']["reservation_status"],"total_centavos"?: number,"trip_id": string,"updated_at"?: string
                  }
                  Update: {
                    "account_id"?: string | null,"company_id"?: string,"created_at"?: string,"created_by"?: string | null,"expires_at"?: string | null,"id"?: string,"refund_due_at"?: string | null,"refunded_at"?: string | null,"refunded_by"?: string | null,"source"?: Database["public"]['Enums']["reservation_source"],"status"?: Database["public"]['Enums']["reservation_status"],"total_centavos"?: number,"trip_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reservations_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reservations_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reservations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reservations_refunded_by_fkey"
      columns: ["refunded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reservations_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "analytics_trips"
      referencedColumns: ["trip_id"]
    },{
      foreignKeyName: "reservations_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "counter_board"
      referencedColumns: ["trip_id"]
    },{
      foreignKeyName: "reservations_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"routes": {
                  Row: {
                    "active": boolean,"company_id": string,"created_at": string,"destination_port_id": string,"duration_min": number,"id": string,"origin_port_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"company_id"?: string,"created_at"?: string,"destination_port_id": string,"duration_min": number,"id"?: string,"origin_port_id": string
                  }
                  Update: {
                    "active"?: boolean,"company_id"?: string,"created_at"?: string,"destination_port_id"?: string,"duration_min"?: number,"id"?: string,"origin_port_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "routes_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "routes_destination_port_id_fkey"
      columns: ["destination_port_id"]
isOneToOne: false
      referencedRelation: "ports"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "routes_origin_port_id_fkey"
      columns: ["origin_port_id"]
isOneToOne: false
      referencedRelation: "ports"
      referencedColumns: ["id"]
    }
                  ]
                },"service_rates": {
                  Row: {
                    "active": boolean,"free_passengers": number,"id": string,"name": string,"needs_driver": boolean,"needs_plate_number": boolean,"price_centavos": number,"route_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"free_passengers"?: number,"id"?: string,"name": string,"needs_driver"?: boolean,"needs_plate_number"?: boolean,"price_centavos": number,"route_id": string,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"free_passengers"?: number,"id"?: string,"name"?: string,"needs_driver"?: boolean,"needs_plate_number"?: boolean,"price_centavos"?: number,"route_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "service_rates_route_id_fkey"
      columns: ["route_id"]
isOneToOne: false
      referencedRelation: "routes"
      referencedColumns: ["id"]
    }
                  ]
                },"tickets": {
                  Row: {
                    "address": string,"age": number,"boarded_at": string | null,"boarded_by": string | null,"class_id": string,"company_id": string,"contact_number": string | null,"created_at": string,"discount_rejected_at": string | null,"discount_rejected_by": string | null,"discount_type_id": string,"edited_at": string | null,"edited_by": string | null,"entered_by": string | null,"fare_centavos": number,"free_with_vehicle": boolean,"full_name": string,"id": string,"issued_at": string | null,"issued_by": string | null,"rejected_discount_type_id": string | null,"reservation_id": string,"status": Database["public"]['Enums']["ticket_status"],"traveler_id": string | null,"trip_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string,"age": number,"boarded_at"?: string | null,"boarded_by"?: string | null,"class_id": string,"company_id": string,"contact_number"?: string | null,"created_at"?: string,"discount_rejected_at"?: string | null,"discount_rejected_by"?: string | null,"discount_type_id": string,"edited_at"?: string | null,"edited_by"?: string | null,"entered_by"?: string | null,"fare_centavos": number,"free_with_vehicle"?: boolean,"full_name": string,"id"?: string,"issued_at"?: string | null,"issued_by"?: string | null,"rejected_discount_type_id"?: string | null,"reservation_id": string,"status"?: Database["public"]['Enums']["ticket_status"],"traveler_id"?: string | null,"trip_id": string,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string,"age"?: number,"boarded_at"?: string | null,"boarded_by"?: string | null,"class_id"?: string,"company_id"?: string,"contact_number"?: string | null,"created_at"?: string,"discount_rejected_at"?: string | null,"discount_rejected_by"?: string | null,"discount_type_id"?: string,"edited_at"?: string | null,"edited_by"?: string | null,"entered_by"?: string | null,"fare_centavos"?: number,"free_with_vehicle"?: boolean,"full_name"?: string,"id"?: string,"issued_at"?: string | null,"issued_by"?: string | null,"rejected_discount_type_id"?: string | null,"reservation_id"?: string,"status"?: Database["public"]['Enums']["ticket_status"],"traveler_id"?: string | null,"trip_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tickets_boarded_by_fkey"
      columns: ["boarded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "accommodation_classes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_discount_type_id_fkey"
      columns: ["discount_type_id"]
isOneToOne: false
      referencedRelation: "discount_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_entered_by_fkey"
      columns: ["entered_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_issued_by_fkey"
      columns: ["issued_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_reservation_id_fkey"
      columns: ["reservation_id"]
isOneToOne: false
      referencedRelation: "reservations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_traveler_id_fkey"
      columns: ["traveler_id"]
isOneToOne: false
      referencedRelation: "travelers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "analytics_trips"
      referencedColumns: ["trip_id"]
    },{
      foreignKeyName: "tickets_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "counter_board"
      referencedColumns: ["trip_id"]
    },{
      foreignKeyName: "tickets_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"travelers": {
                  Row: {
                    "account_id": string,"address": string,"birth_date": string,"contact_number": string | null,"created_at": string,"discount_code": string,"full_name": string,"id": string,"id_status": Database["public"]['Enums']["id_status"],"is_account_holder": boolean,"updated_at": string,"verified_id_type": Database["public"]['Enums']["id_type"] | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"address"?: string,"birth_date": string,"contact_number"?: string | null,"created_at"?: string,"discount_code"?: string,"full_name": string,"id"?: string,"id_status"?: Database["public"]['Enums']["id_status"],"is_account_holder"?: boolean,"updated_at"?: string,"verified_id_type"?: Database["public"]['Enums']["id_type"] | null
                  }
                  Update: {
                    "account_id"?: string,"address"?: string,"birth_date"?: string,"contact_number"?: string | null,"created_at"?: string,"discount_code"?: string,"full_name"?: string,"id"?: string,"id_status"?: Database["public"]['Enums']["id_status"],"is_account_holder"?: boolean,"updated_at"?: string,"verified_id_type"?: Database["public"]['Enums']["id_type"] | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "travelers_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"trip_schedules": {
                  Row: {
                    "company_id": string,"created_at": string,"days": (number)[],"departs_time": string,"id": string,"route_id": string,"updated_at": string,"vessel_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"days": (number)[],"departs_time": string,"id"?: string,"route_id": string,"updated_at"?: string,"vessel_id": string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"days"?: (number)[],"departs_time"?: string,"id"?: string,"route_id"?: string,"updated_at"?: string,"vessel_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "trip_schedules_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trip_schedules_route_id_fkey"
      columns: ["route_id"]
isOneToOne: false
      referencedRelation: "routes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trip_schedules_vessel_id_fkey"
      columns: ["vessel_id"]
isOneToOne: false
      referencedRelation: "vessels"
      referencedColumns: ["id"]
    }
                  ]
                },"trip_seat_counts": {
                  Row: {
                    "capacity": number,"class_id": string,"taken": number,"trip_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "capacity": number,"class_id": string,"taken"?: number,"trip_id": string
                  }
                  Update: {
                    "capacity"?: number,"class_id"?: string,"taken"?: number,"trip_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "trip_seat_counts_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "accommodation_classes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trip_seat_counts_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "analytics_trips"
      referencedColumns: ["trip_id"]
    },{
      foreignKeyName: "trip_seat_counts_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "counter_board"
      referencedColumns: ["trip_id"]
    },{
      foreignKeyName: "trip_seat_counts_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"trips": {
                  Row: {
                    "arrived_at": string | null,"company_id": string,"created_at": string,"departed_at": string | null,"departs_at": string,"id": string,"original_departs_at": string | null,"released": boolean,"reopened_at": string | null,"route_id": string,"schedule_date": string | null,"schedule_id": string | null,"status": Database["public"]['Enums']["trip_status"],"updated_at": string,"vessel_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "arrived_at"?: string | null,"company_id": string,"created_at"?: string,"departed_at"?: string | null,"departs_at": string,"id"?: string,"original_departs_at"?: string | null,"released"?: boolean,"reopened_at"?: string | null,"route_id": string,"schedule_date"?: string | null,"schedule_id"?: string | null,"status"?: Database["public"]['Enums']["trip_status"],"updated_at"?: string,"vessel_id": string
                  }
                  Update: {
                    "arrived_at"?: string | null,"company_id"?: string,"created_at"?: string,"departed_at"?: string | null,"departs_at"?: string,"id"?: string,"original_departs_at"?: string | null,"released"?: boolean,"reopened_at"?: string | null,"route_id"?: string,"schedule_date"?: string | null,"schedule_id"?: string | null,"status"?: Database["public"]['Enums']["trip_status"],"updated_at"?: string,"vessel_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "trips_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trips_route_id_fkey"
      columns: ["route_id"]
isOneToOne: false
      referencedRelation: "routes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trips_schedule_id_fkey"
      columns: ["schedule_id"]
isOneToOne: false
      referencedRelation: "trip_schedules"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trips_vessel_id_fkey"
      columns: ["vessel_id"]
isOneToOne: false
      referencedRelation: "vessels"
      referencedColumns: ["id"]
    }
                  ]
                },"vessel_seats": {
                  Row: {
                    "class_id": string,"seats": number,"vessel_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "class_id": string,"seats": number,"vessel_id": string
                  }
                  Update: {
                    "class_id"?: string,"seats"?: number,"vessel_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vessel_seats_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "accommodation_classes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vessel_seats_vessel_id_fkey"
      columns: ["vessel_id"]
isOneToOne: false
      referencedRelation: "vessels"
      referencedColumns: ["id"]
    }
                  ]
                },"vessels": {
                  Row: {
                    "active": boolean,"company_id": string,"created_at": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"company_id"?: string,"created_at"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "active"?: boolean,"company_id"?: string,"created_at"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vessels_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "analytics_daily": {
                  Row: {
                    "passengers": number,"reservations": number,"revenue": number,"source": Database["public"]['Enums']["reservation_source"],"trip_date": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"analytics_discounts": {
                  Row: {
                    "discount_code": string,"discount_name": string,"revenue": number,"tickets": number,"trip_date": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"analytics_trips": {
                  Row: {
                    "arrived_at": string | null,"boarded_passengers": number,"capacity": number,"departed_at": string | null,"departs_at": string,"fare_revenue": number,"original_departs_at": string | null,"paid_passengers": number,"reserved_passengers": number,"route_id": string,"route_name": string | null,"trip_date": string | null,"trip_id": string,"trip_status": Database["public"]['Enums']["trip_status"],"vessel_name": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "trips_route_id_fkey"
      columns: ["route_id"]
isOneToOne: false
      referencedRelation: "routes"
      referencedColumns: ["id"]
    }
                  ]
                },"counter_board": {
                  Row: {
                    "company_id": string,"departs_at": string,"departs_local": string | null,"origin_port_id": string,"seats_left": number,"trip_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "routes_origin_port_id_fkey"
      columns: ["origin_port_id"]
isOneToOne: false
      referencedRelation: "ports"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trips_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"trip_availability": {
                  Row: {
                    "capacity": number,"class_id": string,"departs_at": string,"route_id": string,"seats_left": number | null,"taken": number,"trip_id": string,"trip_status": Database["public"]['Enums']["trip_status"]
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "trip_seat_counts_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "accommodation_classes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trip_seat_counts_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "analytics_trips"
      referencedColumns: ["trip_id"]
    },{
      foreignKeyName: "trip_seat_counts_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "counter_board"
      referencedColumns: ["trip_id"]
    },{
      foreignKeyName: "trip_seat_counts_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trips_route_id_fkey"
      columns: ["route_id"]
isOneToOne: false
      referencedRelation: "routes"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "account_directory":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,"email": string,"full_name": string,"id": string,"is_member": boolean,"mismatch_count": number,"phone": string,"role": Database["public"]['Enums']["user_role"],"suspended": boolean
            }[]
                           },
"admin_set_role":
{ Args: { "p_role": Database["public"]['Enums']["user_role"],"p_user_id": string }; Returns: undefined
                           },
"admin_set_suspended":
{ Args: { "p_suspended": boolean,"p_user_id": string }; Returns: undefined
                           },
"board_reservation":
{ Args: { "p_reservation_id": string }; Returns: number
                           },
"booth_scan":
{ Args: { "p_token": string }; Returns: Json
                           },
"cancel_reservation":
{ Args: { "p_reservation_id": string }; Returns: undefined
                           },
"cancel_trip":
{ Args: { "p_trip_id": string }; Returns: undefined
                           },
"company_name_available":
{ Args: { "p_name": string }; Returns: boolean
                           },
"create_reservation":
{ Args: { "p_passengers": Json,"p_services"?: Json,"p_trip_id": string }; Returns: string
                           },
"create_walk_in":
{ Args: { "p_passengers": Json,"p_services"?: Json,"p_trip_id": string }; Returns: string
                           },
"delay_trip":
{ Args: { "p_departs_at": string,"p_trip_id": string }; Returns: undefined
                           },
"issue_reservation":
{ Args: { "p_reservation_id": string }; Returns: undefined
                           },
"mark_arrived":
{ Args: { "p_trip_id": string }; Returns: undefined
                           },
"mark_departed":
{ Args: { "p_trip_id": string }; Returns: undefined
                           },
"mark_refunded":
{ Args: { "p_reservation_id": string }; Returns: undefined
                           },
"quote_reservation":
{ Args: { "p_passengers": Json,"p_services"?: Json,"p_trip_id": string }; Returns: Json
                           },
"remove_trip_schedule":
{ Args: { "p_id": string }; Returns: number
                           },
"reservation_qr":
{ Args: { "p_reservation_id": string }; Returns: string
                           },
"restore_trip":
{ Args: { "p_trip_id": string }; Returns: undefined
                           },
"save_trip_schedule":
{ Args: { "p_days": (number)[],"p_id": string,"p_route_id": string,"p_time": string,"p_vessel_id": string }; Returns: number
                           },
"set_ticket_discount_rejected":
{ Args: { "p_rejected": boolean,"p_ticket_id": string }; Returns: undefined
                           },
"staff_update_reservation":
{ Args: { "p_passengers": Json,"p_reservation_id": string,"p_services"?: Json }; Returns: undefined
                           },
"submit_id_reading":
{ Args: { "p_birth_date_on_id": string,"p_id_type": Database["public"]['Enums']["id_type"],"p_name_on_id": string,"p_photo_path": string,"p_traveler_id": string }; Returns: Json
                           },
"undo_departed":
{ Args: { "p_trip_id": string }; Returns: undefined
                           }
          }
          Enums: {
            "id_status": "pending"|"verified"|"mismatch","id_type": "philsys"|"drivers_license"|"passport"|"umid"|"postal_id"|"voters_id"|"school_id"|"senior_citizen_id"|"pwd_id","id_verification_method": "automatic"|"staff_review","id_verification_result": "verified"|"mismatch"|"needs_review"|"rejected"|"unreadable","reservation_source": "app"|"walk_in","reservation_status": "reserved"|"issued"|"completed"|"cancelled"|"expired","ticket_status": "reserved"|"issued"|"boarded"|"cancelled"|"no_show","trip_status": "scheduled"|"boarding"|"departed"|"arrived"|"cancelled","user_role": "passenger"|"staff"|"admin"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "id_status": ["pending", "verified", "mismatch"],"id_type": ["philsys", "drivers_license", "passport", "umid", "postal_id", "voters_id", "school_id", "senior_citizen_id", "pwd_id"],"id_verification_method": ["automatic", "staff_review"],"id_verification_result": ["verified", "mismatch", "needs_review", "rejected", "unreadable"],"reservation_source": ["app", "walk_in"],"reservation_status": ["reserved", "issued", "completed", "cancelled", "expired"],"ticket_status": ["reserved", "issued", "boarded", "cancelled", "no_show"],"trip_status": ["scheduled", "boarding", "departed", "arrived", "cancelled"],"user_role": ["passenger", "staff", "admin"]
          }
        }
} as const
