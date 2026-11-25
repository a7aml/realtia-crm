export interface ErrorDetail {
  field: string;
  message: string;
}

/** The single error shape every API error is returned in. */
export interface ErrorResponse {
  statusCode: number;
  code: string;
  message: string;
  requestId: string;
  timestamp: string;
  details: ErrorDetail[];
}
