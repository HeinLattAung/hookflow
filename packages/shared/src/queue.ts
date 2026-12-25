export const DELIVERY_QUEUE = 'deliveries';

/** Only ids: PostgreSQL holds the data, so a job can never be out of date. */
export interface DeliveryJob {
  projectId: string;
  deliveryId: string;
}
