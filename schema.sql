

CREATE DATABASE IF NOT EXISTS travelmate_tm
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE travelmate_tm;

-- =====================================================================
-- SECTION 1 — Auth Service
-- Tables: users, otps
-- =====================================================================

CREATE TABLE users (
  id                       INT AUTO_INCREMENT PRIMARY KEY,
  first_name               VARCHAR(60) NOT NULL,
  middle_name              VARCHAR(60) NULL,
  last_name                VARCHAR(60) NOT NULL,
  email                    VARCHAR(190) NOT NULL UNIQUE,
  phone_number             VARCHAR(20),
  password                 VARCHAR(255) NOT NULL,          -- bcrypt hash, never plain text
  nationality              VARCHAR(80),
  role                     ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  is_verified              BOOLEAN NOT NULL DEFAULT FALSE,
  refresh_token_hash       VARCHAR(255) DEFAULT NULL,
  refresh_token_expires_at TIMESTAMP NULL DEFAULT NULL,
  created_at               TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE otps (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  email         VARCHAR(190) NOT NULL,        -- NOT a foreign key: a signup OTP is
                                              -- issued before any users row exists
  otp_code      VARCHAR(255) NOT NULL,        -- SHA-256 hash, never the plain code
  purpose       ENUM('signup', 'login', 'password_reset') NOT NULL DEFAULT 'signup',
  is_used       BOOLEAN NOT NULL DEFAULT FALSE,
  is_expired    BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at    TIMESTAMP NOT NULL,           -- the real source of truth for expiry
  attempt_count INT NOT NULL DEFAULT 0,       -- wrong-guess counter
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_otp_email_created (email, created_at)   -- powers the resend rate-limit query
) ENGINE=InnoDB;

-- =====================================================================
-- SECTION 2 — Email Service
-- Tables: emails
-- =====================================================================

CREATE TABLE emails (
  id       INT AUTO_INCREMENT PRIMARY KEY,
  user_id  INT,                               -- nullable: an OTP can be logged
                                              -- before a user fully exists
  email_to VARCHAR(190) NOT NULL,
  subject  VARCHAR(255),
  type     ENUM('otp', 'welcome', 'password_reset') NOT NULL,
  status   ENUM('sent', 'failed') NOT NULL DEFAULT 'sent',
  sent_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_emails_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_emails_user_id (user_id)
) ENGINE=InnoDB;

-- =====================================================================
-- SECTION 3 — Core Trip Service
-- Tables: trips, destinations, destination_reviews, features, faqs
-- =====================================================================

CREATE TABLE trips (
  id                       INT AUTO_INCREMENT PRIMARY KEY,
  user_id                  INT NOT NULL,
  trip_type                ENUM('solo', 'group') NOT NULL DEFAULT 'solo',

  traveler_count           INT NULL,
  age_groups               JSON NULL,

  title                    VARCHAR(150) NULL,
  destinations             JSON NULL,
  country                  VARCHAR(80) NULL,
  origin_city              VARCHAR(120) NULL,
  destination_mode         ENUM('manual', 'ai_selected') NOT NULL DEFAULT 'manual',

  start_date               DATE NULL,
  end_date                 DATE NULL,

  budget_min               DECIMAL(12,2) NULL,
  budget_max               DECIMAL(12,2) NULL,
  currency                 VARCHAR(3) NOT NULL DEFAULT 'PKR',   -- ISO 4217

  interests                JSON NULL,
  accommodation_preference JSON NULL,
  special_requirements     JSON NULL,

  status                   ENUM('draft', 'planned', 'ongoing', 'completed') NOT NULL DEFAULT 'draft',
  itinerary_json           JSON NULL,

  created_at               TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT fk_trips_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  INDEX idx_trips_user_id (user_id),
  CONSTRAINT chk_trips_dates
    CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date),
  CONSTRAINT chk_trips_budget_range
    CHECK (budget_max IS NULL OR budget_min IS NULL OR budget_max >= budget_min)
) ENGINE=InnoDB;

CREATE TABLE destinations (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  name               VARCHAR(120) NOT NULL,
  country            VARCHAR(80) NOT NULL,
  categories         JSON NOT NULL,
  description        TEXT,
  best_time_to_visit VARCHAR(120) NULL,
  must_do_activities JSON NULL,
  cover_photo        VARCHAR(255),
  created_at         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE destination_reviews (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  destination_id INT NOT NULL,
  user_id        INT NOT NULL,
  rating         TINYINT NOT NULL,
  review         TEXT,
  photos         JSON,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_destination_reviews_destination
    FOREIGN KEY (destination_id) REFERENCES destinations(id) ON DELETE CASCADE,
  CONSTRAINT fk_destination_reviews_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT chk_destination_review_range CHECK (rating BETWEEN 1 AND 5)
) ENGINE=InnoDB;


CREATE TABLE features (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  title       VARCHAR(120) NOT NULL,
  description VARCHAR(500) NOT NULL,
  icon_name   VARCHAR(50)  NULL,
  image_url   VARCHAR(255) NULL,
  sort_order  INT NOT NULL DEFAULT 0,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE faqs (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  question   VARCHAR(255) NOT NULL,
  answer     TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
