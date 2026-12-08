CREATE TABLE IF NOT EXISTS submissions (
  id CHAR(36) PRIMARY KEY,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS pages (
  id CHAR(36) PRIMARY KEY,
  submission_id CHAR(36) NOT NULL,
  page_number INT NOT NULL,
  filename VARCHAR(255) NOT NULL,
  mime VARCHAR(32) NOT NULL,
  status VARCHAR(16) NOT NULL,
  ocr_text MEDIUMTEXT NULL,
  edited_text MEDIUMTEXT NULL,
  revision INT NOT NULL DEFAULT 0,
  error_message VARCHAR(500) NULL,
  UNIQUE KEY page_order (submission_id, page_number),
  FOREIGN KEY (submission_id) REFERENCES submissions(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
