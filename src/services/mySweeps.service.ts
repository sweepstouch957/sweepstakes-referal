import { api } from "../http/client";

export interface MyStore { id: string; name: string; slug: string; image: string; address: string }
export interface MyTicket { code: string; method: string; issuedAt: string | null; store: MyStore | null }
export interface MySweep {
  id: string;
  name: string;
  image: string;
  status: string;
  startDate: string | null;
  endDate: string | null;
  prizes: { name: string; image: string; value: number }[];
  winnersCount: number;
  won: boolean;
  stores: MyStore[];
  tickets: MyTicket[];
}
export interface MySweepsResponse {
  ok: boolean;
  customer: { firstName: string; lastName: string; phoneMasked: string };
  totals: { tickets: number; sweepstakes: number; active: number; stores: number };
  sweepstakes: MySweep[];
}

export async function getMySweeps(token: string): Promise<MySweepsResponse> {
  const { data } = await api.get<MySweepsResponse>("/sweepstakes/participants/my-sweeps", {
    headers: { Authorization: `Bearer ${token}` },
  });
  return data;
}
