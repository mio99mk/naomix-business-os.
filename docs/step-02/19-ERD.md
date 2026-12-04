# Core ERD (logical, not validated)
```mermaid
erDiagram
 WORKSPACE ||--o{ COMPANY : contains
 COMPANY ||--o{ CONTACT : has
 COMPANY ||--o{ OPPORTUNITY : offers
 PARTNER ||--o{ TEAM : organizes
 TEAM ||--o{ CERTIFICATION : holds
 PROJECT ||--o{ ASSIGNMENT : requires
 TEAM ||--o{ ASSIGNMENT : fulfills
 PROJECT ||--o{ WORKLOG : records
 PROJECT ||--o{ INVOICE : bills
 INVOICE ||--o{ PAYMENT_ALLOCATION : receives
 PAYMENT ||--o{ PAYMENT_ALLOCATION : allocates
 COURSE ||--o{ LESSON : contains
 ASSESSMENT ||--o{ ATTEMPT : records
 DOCUMENT ||--o{ DOCUMENT_VERSION : versions
```
Full physical schema and data dictionary remain pending.
