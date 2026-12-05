-- PV montage orders (Aufträge) for a workspace: status pipeline, photo checklist,
-- time log and Abnahme protocol with signature.
CREATE TABLE pv_orders(
  workspace_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  number VARCHAR(40) NOT NULL,
  title VARCHAR(200) NOT NULL CHECK(CHAR_LENGTH(title) BETWEEN 1 AND 200),
  client VARCHAR(200) NULL,
  contact VARCHAR(200) NULL,
  address VARCHAR(300) NULL,
  kwp DECIMAL(9,2) NULL CHECK(kwp IS NULL OR kwp > 0),
  modules INT NULL CHECK(modules IS NULL OR modules > 0),
  inverter VARCHAR(200) NULL,
  roof VARCHAR(20) NULL,
  model VARCHAR(16) NOT NULL DEFAULT 'subcontract' CHECK(model IN ('brokerage','subcontract','direct')),
  status VARCHAR(16) NOT NULL DEFAULT 'planned' CHECK(status IN ('planned','montage','dc_done','ac_done','accepted','cancelled')),
  start_date DATE NULL,
  end_date DATE NULL,
  price DECIMAL(12,2) NULL CHECK(price IS NULL OR price >= 0),
  notes TEXT NULL,
  version INT NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY(workspace_id,id),
  UNIQUE KEY pv_number(workspace_id,number),
  KEY pv_status(workspace_id,status),
  FOREIGN KEY(workspace_id) REFERENCES workspaces(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE pv_photos(
  workspace_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  order_id CHAR(36) NOT NULL,
  step VARCHAR(40) NOT NULL,
  file_name VARCHAR(200) NOT NULL,
  mime VARCHAR(40) NOT NULL,
  bytes INT NOT NULL,
  uploaded_by CHAR(36) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY(workspace_id,id),
  KEY pv_photo_order(workspace_id,order_id,step),
  FOREIGN KEY(workspace_id,order_id) REFERENCES pv_orders(workspace_id,id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE pv_time(
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  workspace_id CHAR(36) NOT NULL,
  order_id CHAR(36) NOT NULL,
  date DATE NOT NULL,
  kind VARCHAR(10) NOT NULL CHECK(kind IN ('work','travel','break')),
  minutes INT NOT NULL CHECK(minutes BETWEEN 1 AND 1440),
  people INT NOT NULL DEFAULT 1 CHECK(people BETWEEN 1 AND 50),
  note VARCHAR(300) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY pv_time_order(workspace_id,order_id,date),
  FOREIGN KEY(workspace_id,order_id) REFERENCES pv_orders(workspace_id,id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE pv_acceptance(
  workspace_id CHAR(36) NOT NULL,
  order_id CHAR(36) NOT NULL,
  signer VARCHAR(200) NOT NULL CHECK(CHAR_LENGTH(signer) BETWEEN 1 AND 200),
  place VARCHAR(200) NULL,
  defects TEXT NULL,
  signature MEDIUMTEXT NOT NULL,
  signed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY(workspace_id,order_id),
  FOREIGN KEY(workspace_id,order_id) REFERENCES pv_orders(workspace_id,id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
