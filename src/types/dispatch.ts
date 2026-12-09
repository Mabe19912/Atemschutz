export type DispatchPriority = 'sosi' | 'info';
export type DispatchStatus = 'active' | 'closed';

export interface DispatchVehicleSnapshot {
  vehicleId: string;
  callsign: string;
  vehicleType: string;
  station: string;
}

export interface DispatchRecipient {
  userId?: string;
  name: string;
  rank: string;
  vehicleId: string;
  vehicleCallsign: string;
}

export interface DispatchAck {
  userId: string;
  name: string;
  rank: string;
  ackedAt: string;
}

export interface DispatchAlarm {
  id: string;
  alarmNumber: string;
  keyword: string;
  location: string;
  details: string;
  radioChannel: string;
  priority: DispatchPriority;
  status: DispatchStatus;
  dispatchedById: string;
  dispatchedByName: string;
  dispatchedByRank: string;
  vehicles: DispatchVehicleSnapshot[];
  recipients: DispatchRecipient[];
  acks: DispatchAck[];
  createdAt: string;
  closedAt: string;
}
