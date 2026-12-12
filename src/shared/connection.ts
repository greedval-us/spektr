export type Endpoint = { ip: string; port: number };
export type Access = {
  configured: boolean; remembered: boolean; ip: string; healthPort: number | null;
  port?: number; tls?: boolean; approvalCode: string; restoreError: string;
};
