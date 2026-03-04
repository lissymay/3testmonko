CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS companies (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  address_line1 TEXT NOT NULL,
  address_line2 TEXT,
  city TEXT,
  country TEXT,
  vat_number TEXT
);

CREATE TABLE IF NOT EXISTS clients (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  company_id INT NOT NULL REFERENCES companies(id)
);

CREATE TABLE IF NOT EXISTS sender_profile (
  id INT PRIMARY KEY,
  name TEXT NOT NULL,
  address_line1 TEXT NOT NULL,
  address_line2 TEXT,
  city TEXT,
  country TEXT,
  email TEXT,
  phone TEXT
);

CREATE TABLE IF NOT EXISTS invoice_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  email TEXT NOT NULL,
  payload JSONB NOT NULL,
  status TEXT NOT NULL,
  error TEXT
);

CREATE SEQUENCE IF NOT EXISTS invoice_number_seq START 1;

CREATE TABLE IF NOT EXISTS invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES invoice_requests(id),
  client_id INT NOT NULL REFERENCES clients(id),
  company_id INT NOT NULL REFERENCES companies(id),
  invoice_number TEXT NOT NULL UNIQUE,
  issue_date DATE NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  total_cents INT NOT NULL,
  status TEXT NOT NULL,
  pdf_bytes BYTEA,
  pdf_generated_at TIMESTAMPTZ,
  emailed_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS invoice_items (
  id SERIAL PRIMARY KEY,
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  amount_cents INT NOT NULL
);

-- Basic seed data for demo/testing
INSERT INTO companies (id, name, address_line1, address_line2, city, country, vat_number)
VALUES
  (1, 'ACME Corp', '1 Main St', NULL, 'Springfield', 'US', NULL),
  (2, 'Global Solutions Inc.', '45 Business Parkway', 'Suite 200', 'New York', 'US', 'US123456789'),
  (3, 'TechNova GmbH', 'Am Bahnhof 10', NULL, 'Munich', 'DE', 'DE276384756'),
  (4, 'Soleil Ltd', 'Rue de la Paix 15', NULL, 'Paris', 'FR', 'FR883746291'),
  (5, 'Sunrise Enterprises', 'Level 5, 22 Harbour Road', NULL, 'Hong Kong', 'HK', 'HK993847261'),
  (6, 'Innovatech S.A.', 'Av. Libertador 1250', 'Piso 8', 'Buenos Aires', 'AR', 'AR30-12345678-9'),
  (7, 'Eastern Traders Co.', 'Unit 3B, 18th Floor, Tower 2', 'World Trade Centre', 'Dubai', 'AE', NULL)
ON CONFLICT DO NOTHING;

INSERT INTO clients (id, email, first_name, last_name, company_id)
VALUES
  (1, 'jane.doe@acmecorp.com', 'Jane', 'Doe', 1),
  (2, 'john.smith@globalsolutions.com', 'John', 'Smith', 2),
  (3, 'maria.schmidt@technova.de', 'Maria', 'Schmidt', 3),
  (4, 'pierre.dubois@soleil.fr', 'Pierre', 'Dubois', 4),
  (5, 'li.wei@sunrise.hk', 'Li', 'Wei', 5),
  (6, 'carlos.gomez@innovatech.ar', 'Carlos', 'Gomez', 6),
  (7, 'fatima.alhashmi@eastern.ae', 'Fatima', 'Al Hashmi', 7),
  (8, 'robert.jones@globalsolutions.com', 'Robert', 'Jones', 2),
  (9, 'emma.brown@acmecorp.com', 'Emma', 'Brown', 1),
  (10, 'david.kim@sunrise.hk', 'David', 'Kim', 5)
ON CONFLICT DO NOTHING;

INSERT INTO sender_profile (id, name, address_line1, address_line2, city, country, email, phone)
VALUES
  (1, 'Your Company LLC', '99 Sender Ave', NULL, 'Metropolis', 'US', 'sender@example.com', '+1 555 0100'),
  (2, 'Main Office HQ', '1 Corporate Blvd', 'Floor 15', 'Chicago', 'US', 'info@yourcompany.com', '+1 312 555 1234'),
  (3, 'European Branch', 'Europa Plaza 5', 'Office 301', 'Amsterdam', 'NL', 'europe@yourcompany.com', '+31 20 555 6789'),
  (4, 'Asia Pacific Division', 'Tower 1, Central Plaza', 'Unit 1201', 'Singapore', 'SG', 'asia@yourcompany.com', '+65 6555 1111'),
  (5, 'Latin America Office', 'Paseo de la Reforma 250', 'Torre B, Piso 10', 'Mexico City', 'MX', 'latinamerica@yourcompany.com', '+52 55 5555 2222'),
  (6, 'Research & Development', 'Innovation Campus', 'Building 7', 'Boston', 'US', 'r&d@yourcompany.com', '+1 617 555 3333'),
  (7, 'Customer Support', 'Service Centre', 'Wing C', 'Denver', 'US', 'support@yourcompany.com', '+1 720 555 4444')
ON CONFLICT (id) DO NOTHING;

