export type Endpoint = { ip: string; port: number };
export type Access = {
  configured: boolean; remembered: boolean; ip: string; healthPort: number | null;
  port?: number; tls?: boolean; approvalCode: string; restoreError: string;
};

// Access.port is the gRPC port, while Endpoint.port is the HTTP health port.
export type ServerAddress = Readonly<{
  ip: string; httpPort: number | null; grpcPort: number | undefined; tls: boolean | undefined;
}>;
