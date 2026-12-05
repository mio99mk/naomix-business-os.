-- Montage: chat per PV order, a private link for the client (Auftraggeber), and the id of a project moved from naomix.eu/app.
ALTER TABLE pv_orders ADD COLUMN client_token CHAR(40) NULL, ADD COLUMN legacy_id VARCHAR(40) NULL;
CREATE UNIQUE INDEX pv_client_token ON pv_orders(client_token);
CREATE UNIQUE INDEX pv_legacy ON pv_orders(workspace_id, legacy_id);
CREATE TABLE pv_messages(
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  workspace_id CHAR(36) NOT NULL,
  order_id CHAR(36) NOT NULL,
  role VARCHAR(10) NOT NULL CHECK(role IN ('office','fitter','client')),
  author VARCHAR(120) NOT NULL,
  body TEXT NOT NULL,
  legacy_id VARCHAR(40) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY pv_messages_order(workspace_id, order_id, created_at),
  UNIQUE KEY pv_messages_legacy(workspace_id, legacy_id),
  FOREIGN KEY(workspace_id, order_id) REFERENCES pv_orders(workspace_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
ALTER TABLE pv_photos ADD COLUMN legacy_id VARCHAR(40) NULL;
CREATE UNIQUE INDEX pv_photos_legacy ON pv_photos(workspace_id, legacy_id);
ALTER TABLE pv_time ADD COLUMN legacy_id VARCHAR(40) NULL;
CREATE UNIQUE INDEX pv_time_legacy ON pv_time(workspace_id, legacy_id);
