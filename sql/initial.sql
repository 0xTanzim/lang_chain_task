-- Create additional schemas to test multi-schema discovery
CREATE SCHEMA IF NOT EXISTS hr;
CREATE SCHEMA IF NOT EXISTS sales;

-- 1. EDUCATION DOMAIN (Public Schema)
CREATE TABLE IF NOT EXISTS students (
    student_id SERIAL PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT UNIQUE,
    enrollment_date DATE DEFAULT CURRENT_DATE,
    grade_level INT
);

CREATE TABLE IF NOT EXISTS courses (
    course_id SERIAL PRIMARY KEY,
    course_code TEXT UNIQUE NOT NULL,
    course_name TEXT NOT NULL,
    description TEXT,
    credits INT DEFAULT 3,
    department TEXT
);

CREATE TABLE IF NOT EXISTS teachers (
    teacher_id SERIAL PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT UNIQUE,
    department TEXT,
    hire_date DATE DEFAULT CURRENT_DATE,
    salary NUMERIC
);

CREATE TABLE IF NOT EXISTS enrollments (
    enrollment_id SERIAL PRIMARY KEY,
    student_id INT REFERENCES students(student_id),
    course_id INT REFERENCES courses(course_id),
    enrollment_date DATE DEFAULT CURRENT_DATE,
    grade TEXT,
    UNIQUE(student_id, course_id)
);

CREATE TABLE IF NOT EXISTS attendance (
    attendance_id SERIAL PRIMARY KEY,
    student_id INT REFERENCES students(student_id),
    course_id INT REFERENCES courses(course_id),
    status TEXT CHECK (status IN ('present', 'absent', 'late', 'excused')),
    attendance_date DATE DEFAULT CURRENT_DATE,
    notes TEXT
);

COMMENT ON TABLE students IS 'Contains student demographic info and enrollment status';
COMMENT ON TABLE courses IS 'Academic courses offered by the institution';
COMMENT ON TABLE teachers IS 'Faculty and staff information for educational services';
COMMENT ON TABLE enrollments IS 'Student course registrations and academic records';
COMMENT ON TABLE attendance IS 'Daily logs of student presence and absences by course';

-- 2. HR DOMAIN (HR Schema)
CREATE TABLE IF NOT EXISTS hr.departments (
    department_id SERIAL PRIMARY KEY,
    department_name TEXT UNIQUE NOT NULL,
    manager_id INT,
    budget NUMERIC,
    location TEXT
);

CREATE TABLE IF NOT EXISTS hr.employees (
    employee_id SERIAL PRIMARY KEY,
    first_name TEXT,
    last_name TEXT,
    email TEXT UNIQUE,
    department_id INT REFERENCES hr.departments(department_id),
    job_title TEXT,
    salary NUMERIC,
    hire_date DATE,
    manager_id INT REFERENCES hr.employees(employee_id)
);

CREATE TABLE IF NOT EXISTS hr.payroll (
    payroll_id SERIAL PRIMARY KEY,
    employee_id INT REFERENCES hr.employees(employee_id),
    pay_period_start DATE,
    pay_period_end DATE,
    gross_pay NUMERIC,
    deductions NUMERIC,
    net_pay NUMERIC,
    payment_date DATE
);

CREATE TABLE IF NOT EXISTS hr.benefits (
    benefit_id SERIAL PRIMARY KEY,
    employee_id INT REFERENCES hr.employees(employee_id),
    benefit_type TEXT,
    coverage_amount NUMERIC,
    premium NUMERIC,
    effective_date DATE
);

COMMENT ON TABLE hr.departments IS 'Organizational departments and their management structure';
COMMENT ON TABLE hr.employees IS 'Complete employee records including hierarchy and compensation';
COMMENT ON TABLE hr.payroll IS 'Payroll processing and payment history records';
COMMENT ON TABLE hr.benefits IS 'Employee benefits enrollment and coverage information';

-- 3. SALES DOMAIN (Sales Schema)
CREATE TABLE IF NOT EXISTS sales.customers (
    customer_id SERIAL PRIMARY KEY,
    company_name TEXT,
    contact_name TEXT,
    email TEXT UNIQUE,
    phone TEXT,
    address TEXT,
    city TEXT,
    state TEXT,
    zip_code TEXT,
    country TEXT DEFAULT 'USA',
    credit_limit NUMERIC DEFAULT 50000
);

CREATE TABLE IF NOT EXISTS sales.products (
    product_id SERIAL PRIMARY KEY,
    sku TEXT UNIQUE,
    name TEXT,
    description TEXT,
    category TEXT,
    price NUMERIC,
    cost NUMERIC,
    stock_count INT,
    reorder_level INT DEFAULT 10,
    discontinued BOOLEAN DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS sales.orders (
    order_id SERIAL PRIMARY KEY,
    customer_id INT REFERENCES sales.customers(customer_id),
    order_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    required_date DATE,
    shipped_date DATE,
    ship_address TEXT,
    ship_city TEXT,
    ship_state TEXT,
    ship_zip TEXT,
    ship_country TEXT DEFAULT 'USA',
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'shipped', 'delivered', 'cancelled'))
);

CREATE TABLE IF NOT EXISTS sales.order_items (
    order_item_id SERIAL PRIMARY KEY,
    order_id INT REFERENCES sales.orders(order_id),
    product_id INT REFERENCES sales.products(product_id),
    quantity INT,
    unit_price NUMERIC,
    discount DECIMAL(3,2) DEFAULT 0.00
);

CREATE TABLE IF NOT EXISTS sales.invoices (
    invoice_id SERIAL PRIMARY KEY,
    order_id INT REFERENCES sales.orders(order_id),
    invoice_date DATE DEFAULT CURRENT_DATE,
    due_date DATE,
    total_amount NUMERIC,
    paid_amount NUMERIC DEFAULT 0,
    payment_status TEXT DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'partial', 'paid', 'overdue'))
);

COMMENT ON TABLE sales.customers IS 'Customer account information and billing details';
COMMENT ON TABLE sales.products IS 'Product catalog with pricing and inventory information';
COMMENT ON TABLE sales.orders IS 'Customer order headers with shipping and status information';
COMMENT ON TABLE sales.order_items IS 'Detailed line items for each customer order';
COMMENT ON TABLE sales.invoices IS 'Billing and payment tracking for completed orders';

-- 4. GENERAL TABLES (Public Schema)
CREATE TABLE IF NOT EXISTS addresses (
    address_id SERIAL PRIMARY KEY,
    street_address TEXT,
    city TEXT,
    state TEXT,
    zip_code TEXT,
    country TEXT DEFAULT 'USA',
    address_type TEXT CHECK (address_type IN ('home', 'work', 'billing', 'shipping'))
);

CREATE TABLE IF NOT EXISTS contacts (
    contact_id SERIAL PRIMARY KEY,
    entity_type TEXT CHECK (entity_type IN ('student', 'employee', 'customer', 'supplier')),
    entity_id INT,
    contact_type TEXT CHECK (contact_type IN ('email', 'phone', 'mobile', 'fax')),
    contact_value TEXT,
    is_primary BOOLEAN DEFAULT FALSE
);

COMMENT ON TABLE addresses IS 'Reusable address information for various entities';
COMMENT ON TABLE contacts IS 'Flexible contact information storage for all entity types';

-- 2. HR DOMAIN (HR Schema)
CREATE TABLE IF NOT EXISTS hr.employees (
    employee_id SERIAL PRIMARY KEY,
    first_name TEXT,
    last_name TEXT,
    department TEXT,
    salary NUMERIC,
    hire_date DATE
);

CREATE TABLE IF NOT EXISTS hr.payroll (
    id SERIAL PRIMARY KEY,
    employee_id INT REFERENCES hr.employees(employee_id),
    amount NUMERIC,
    payment_date DATE
);

-- 3. SALES DOMAIN (Sales Schema)
CREATE TABLE IF NOT EXISTS sales.products (
    product_id SERIAL PRIMARY KEY,
    sku TEXT UNIQUE,
    name TEXT,
    price NUMERIC,
    stock_count INT
);

CREATE TABLE IF NOT EXISTS sales.orders (
    order_id SERIAL PRIMARY KEY,
    product_id INT REFERENCES sales.products(product_id),
    quantity INT,
    order_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. INSERT SAMPLE DATA

-- Education Domain Data
INSERT INTO students (full_name, email, enrollment_date, grade_level) VALUES
('John Doe', 'john.doe@student.edu', '2023-09-01', 10),
('Jane Smith', 'jane.smith@student.edu', '2023-09-01', 10),
('Alice Brown', 'alice.brown@student.edu', '2023-08-15', 11),
('Bob Wilson', 'bob.wilson@student.edu', '2023-08-15', 12),
('Charlie Davis', 'charlie.davis@student.edu', '2023-09-01', 9),
('Diana Evans', 'diana.evans@student.edu', '2023-08-15', 11),
('Frank Garcia', 'frank.garcia@student.edu', '2023-09-01', 10),
('Grace Hernandez', 'grace.hernandez@student.edu', '2023-08-15', 12);

INSERT INTO courses (course_code, course_name, description, credits, department) VALUES
('MATH101', 'Introduction to Mathematics', 'Basic algebra and geometry concepts', 3, 'Mathematics'),
('ENG201', 'English Literature', 'Study of classic and modern literature', 3, 'English'),
('SCI301', 'Physics Fundamentals', 'Basic principles of physics', 4, 'Science'),
('HIST102', 'World History', 'Survey of world civilizations', 3, 'History'),
('CS101', 'Introduction to Programming', 'Basic programming concepts', 3, 'Computer Science'),
('ART105', 'Digital Art', 'Computer-based art creation', 2, 'Arts');

INSERT INTO teachers (full_name, email, department, hire_date, salary) VALUES
('Dr. Robert Johnson', 'r.johnson@school.edu', 'Mathematics', '2020-08-15', 65000),
('Prof. Sarah Williams', 's.williams@school.edu', 'English', '2019-08-20', 62000),
('Dr. Michael Chen', 'm.chen@school.edu', 'Science', '2021-01-10', 68000),
('Ms. Lisa Rodriguez', 'l.rodriguez@school.edu', 'History', '2018-08-25', 60000),
('Mr. David Kim', 'd.kim@school.edu', 'Computer Science', '2022-01-15', 70000);

INSERT INTO enrollments (student_id, course_id, enrollment_date, grade) VALUES
(1, 1, '2023-09-01', 'A'),
(1, 2, '2023-09-01', 'B+'),
(2, 1, '2023-09-01', 'A-'),
(2, 3, '2023-09-01', 'B'),
(3, 4, '2023-08-15', 'A'),
(3, 5, '2023-08-15', 'B+'),
(4, 2, '2023-08-15', 'A-'),
(4, 6, '2023-08-15', 'A'),
(5, 1, '2023-09-01', 'B'),
(6, 3, '2023-08-15', 'A'),
(7, 5, '2023-09-01', 'A-'),
(8, 4, '2023-08-15', 'B+');

INSERT INTO attendance (student_id, course_id, status, attendance_date, notes) VALUES
(1, 1, 'absent', CURRENT_DATE - INTERVAL '1 day', 'Sick leave'),
(1, 1, 'absent', CURRENT_DATE - INTERVAL '2 days', 'Family emergency'),
(2, 1, 'present', CURRENT_DATE - INTERVAL '1 day', NULL),
(3, 4, 'late', CURRENT_DATE - INTERVAL '1 day', 'Traffic delay'),
(4, 2, 'present', CURRENT_DATE - INTERVAL '1 day', NULL),
(5, 1, 'excused', CURRENT_DATE - INTERVAL '1 day', 'Medical appointment'),
(6, 3, 'present', CURRENT_DATE - INTERVAL '1 day', NULL),
(7, 5, 'present', CURRENT_DATE - INTERVAL '1 day', NULL),
(8, 4, 'late', CURRENT_DATE - INTERVAL '1 day', 'Overslept');

-- HR Domain Data
INSERT INTO hr.departments (department_name, budget, location) VALUES
('Information Technology', 500000, 'Building A'),
('Human Resources', 200000, 'Building B'),
('Finance', 300000, 'Building C'),
('Operations', 400000, 'Building D'),
('Sales', 350000, 'Building E');

-- Update department managers after inserting employees
INSERT INTO hr.employees (first_name, last_name, email, department_id, job_title, salary, hire_date) VALUES
('Michael', 'Scott', 'm.scott@company.com', 5, 'Regional Manager', 75000, '2015-03-15'),
('Jim', 'Halpert', 'j.halpert@company.com', 5, 'Sales Representative', 60000, '2016-01-20'),
('Pam', 'Beesly', 'p.beesly@company.com', 2, 'Receptionist', 45000, '2015-03-15'),
('Dwight', 'Schrute', 'd.schrute@company.com', 5, 'Assistant Regional Manager', 55000, '2016-02-10'),
('Angela', 'Martin', 'a.martin@company.com', 3, 'Senior Accountant', 65000, '2015-04-01'),
('Kevin', 'Malone', 'k.malone@company.com', 3, 'Accountant', 50000, '2015-05-15'),
('Oscar', 'Martinez', 'o.martinez@company.com', 3, 'Accountant', 52000, '2015-06-01'),
('Stanley', 'Hudson', 's.hudson@company.com', 5, 'Sales Representative', 58000, '2015-07-10'),
('Phyllis', 'Vance', 'p.vance@company.com', 5, 'Sales Representative', 57000, '2015-08-05'),
('Meredith', 'Palmer', 'm.palmer@company.com', 4, 'Supplier Relations', 48000, '2015-09-20');

-- Update department managers
UPDATE hr.departments SET manager_id = 1 WHERE department_name = 'Sales';
UPDATE hr.departments SET manager_id = 3 WHERE department_name = 'Human Resources';
UPDATE hr.departments SET manager_id = 5 WHERE department_name = 'Finance';

INSERT INTO hr.payroll (employee_id, pay_period_start, pay_period_end, gross_pay, deductions, net_pay, payment_date) VALUES
(1, '2024-01-01', '2024-01-15', 2884.62, 288.46, 2596.16, '2024-01-15'),
(2, '2024-01-01', '2024-01-15', 2307.69, 230.77, 2076.92, '2024-01-15'),
(3, '2024-01-01', '2024-01-15', 1730.77, 173.08, 1557.69, '2024-01-15'),
(4, '2024-01-01', '2024-01-15', 2115.38, 211.54, 1903.84, '2024-01-15'),
(5, '2024-01-01', '2024-01-15', 2500.00, 250.00, 2250.00, '2024-01-15');

INSERT INTO hr.benefits (employee_id, benefit_type, coverage_amount, premium, effective_date) VALUES
(1, 'Health Insurance', 500000, 150, '2024-01-01'),
(1, 'Dental Insurance', 5000, 25, '2024-01-01'),
(2, 'Health Insurance', 400000, 120, '2024-01-01'),
(3, 'Health Insurance', 300000, 90, '2024-01-01'),
(4, 'Health Insurance', 350000, 105, '2024-01-01'),
(5, 'Health Insurance', 450000, 135, '2024-01-01');

-- Sales Domain Data
INSERT INTO sales.customers (company_name, contact_name, email, phone, address, city, state, zip_code, credit_limit) VALUES
('TechCorp Inc', 'John Anderson', 'j.anderson@techcorp.com', '555-0101', '123 Business St', 'San Francisco', 'CA', '94105', 100000),
('Global Solutions', 'Sarah Johnson', 's.johnson@globalsolutions.com', '555-0102', '456 Commerce Ave', 'New York', 'NY', '10001', 75000),
('Innovate LLC', 'Mike Davis', 'm.davis@innovate.com', '555-0103', '789 Innovation Dr', 'Austin', 'TX', '78701', 50000),
('DataSys Corp', 'Lisa Chen', 'l.chen@datasys.com', '555-0104', '321 Data Blvd', 'Seattle', 'WA', '98101', 80000),
('WebTech Solutions', 'David Wilson', 'd.wilson@webtech.com', '555-0105', '654 Web St', 'Boston', 'MA', '02101', 60000);

INSERT INTO sales.products (sku, name, description, category, price, cost, stock_count, reorder_level) VALUES
('LAPTOP-001', 'Business Laptop', 'High-performance business laptop', 'Electronics', 1299.99, 900.00, 25, 5),
('MOUSE-001', 'Wireless Mouse', 'Ergonomic wireless mouse', 'Accessories', 29.99, 15.00, 100, 20),
('MONITOR-001', '27" 4K Monitor', 'Professional 4K display monitor', 'Electronics', 499.99, 300.00, 15, 3),
('KEYBOARD-001', 'Mechanical Keyboard', 'RGB backlit mechanical keyboard', 'Accessories', 149.99, 80.00, 50, 10),
('SOFTWARE-001', 'Office Suite License', 'Complete office productivity software', 'Software', 299.99, 50.00, 200, 25),
('HEADSET-001', 'Noise-Cancelling Headset', 'Professional noise-cancelling headset', 'Accessories', 199.99, 120.00, 30, 8),
('TABLET-001', 'Business Tablet', '10" business tablet with stylus', 'Electronics', 699.99, 450.00, 20, 4),
('STORAGE-001', 'External SSD 1TB', 'High-speed external SSD storage', 'Storage', 199.99, 120.00, 40, 10);

INSERT INTO sales.orders (customer_id, order_date, required_date, status, ship_address, ship_city, ship_state, ship_zip, ship_country) VALUES
(1, '2024-01-15 10:30:00', '2024-01-20', 'shipped', '123 Business St', 'San Francisco', 'CA', '94105', 'USA'),
(2, '2024-01-16 14:15:00', '2024-01-22', 'processing', '456 Commerce Ave', 'New York', 'NY', '10001', 'USA'),
(3, '2024-01-17 09:45:00', '2024-01-25', 'pending', '789 Innovation Dr', 'Austin', 'TX', '78701', 'USA'),
(4, '2024-01-18 16:20:00', '2024-01-24', 'shipped', '321 Data Blvd', 'Seattle', 'WA', '98101', 'USA'),
(5, '2024-01-19 11:00:00', '2024-01-26', 'delivered', '654 Web St', 'Boston', 'MA', '02101', 'USA');

INSERT INTO sales.order_items (order_id, product_id, quantity, unit_price, discount) VALUES
(1, 1, 2, 1299.99, 0.05),
(1, 2, 5, 29.99, 0.00),
(1, 4, 3, 149.99, 0.00),
(2, 3, 1, 499.99, 0.10),
(2, 6, 2, 199.99, 0.00),
(3, 7, 1, 699.99, 0.00),
(3, 8, 2, 199.99, 0.05),
(4, 1, 1, 1299.99, 0.00),
(4, 5, 10, 299.99, 0.15),
(5, 2, 10, 29.99, 0.00),
(5, 4, 2, 149.99, 0.00),
(5, 6, 1, 199.99, 0.00);

INSERT INTO sales.invoices (order_id, invoice_date, due_date, total_amount, paid_amount, payment_status) VALUES
(1, '2024-01-15', '2024-02-14', 2899.90, 2899.90, 'paid'),
(2, '2024-01-16', '2024-02-15', 1199.90, 600.00, 'partial'),
(4, '2024-01-18', '2024-02-17', 4299.90, 4299.90, 'paid'),
(5, '2024-01-19', '2024-02-18', 899.70, 899.70, 'paid');

-- General Tables Data
INSERT INTO addresses (street_address, city, state, zip_code, country, address_type) VALUES
('123 Main St', 'Springfield', 'IL', '62701', 'USA', 'home'),
('456 Oak Ave', 'Riverside', 'CA', '92501', 'USA', 'work'),
('789 Pine Rd', 'Madison', 'WI', '53703', 'USA', 'billing'),
('321 Elm St', 'Portland', 'OR', '97201', 'USA', 'shipping'),
('654 Maple Dr', 'Denver', 'CO', '80202', 'USA', 'home');

INSERT INTO contacts (entity_type, entity_id, contact_type, contact_value, is_primary) VALUES
('student', 1, 'email', 'john.doe@student.edu', true),
('student', 1, 'phone', '555-1001', false),
('employee', 1, 'email', 'm.scott@company.com', true),
('employee', 1, 'phone', '555-2001', false),
('customer', 1, 'email', 'j.anderson@techcorp.com', true),
('customer', 1, 'phone', '555-0101', false),
('student', 2, 'email', 'jane.smith@student.edu', true),
('employee', 2, 'email', 'j.halpert@company.com', true),
('customer', 2, 'email', 's.johnson@globalsolutions.com', true);
