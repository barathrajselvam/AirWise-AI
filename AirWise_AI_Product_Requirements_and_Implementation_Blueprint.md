# AirWise AI — Product Requirements & Implementation Blueprint

**Document version:** 1.0  
**Product:** AirWise AI  
**Platform:** Responsive web application  
**Launch geography:** India — multiple cities  
**Audience:** Families, individuals, communities and local authorities  
**AI approach:** Multi-agent GenAI architecture  
**Proposed delivery horizon:** 28 weeks

---

## 1. Executive summary

AirWise AI is a location-aware environmental intelligence assistant that helps families and communities make practical decisions during severe winter smog and other urban air-pollution events.

It combines environmental measurements, weather and forecast data, household preferences, trusted environmental guidance and a multi-agent GenAI system. It turns this context into actionable daily routines, indoor-air recommendations, cleaner mobility choices and community-level initiatives.

The product must prioritize evidence, safety, affordability and transparency. It must distinguish measured conditions from forecasts and estimates, disclose data freshness and coverage, and never present unsupported health claims or fabricated environmental readings.

### Product vision

Make clean-air decisions accessible, understandable and actionable for everyone.

### Primary outcomes

1. Help users understand local air quality and pollution trends.
2. Help households reduce avoidable exposure to pollution.
3. Improve indoor-air practices using practical, affordable actions.
4. Encourage lower-emission routines and transport alternatives.
5. Explain the environmental and financial impact of completed actions.
6. Enable communities to identify local issues and coordinate responses.

---

## 2. Product objectives and principles

### Business objectives

| Objective | Intended outcome |
|---|---|
| Environmental awareness | Improve understanding of local pollution |
| Behavioral change | Increase adoption of lower-emission activities |
| Household protection | Support better exposure-reduction decisions |
| Community engagement | Encourage collective environmental action |
| Environmental intelligence | Establish a reusable multi-city data platform |
| Scalability | Add cities without redesigning the platform |

### Product principles

- **Action over information:** Important alerts should include practical next steps.
- **Personalization over generic advice:** Recommendations should reflect location, lifestyle, affordability and constraints.
- **Evidence over assumptions:** Advice must be grounded in verified data or clearly labelled guidance.
- **Accessibility over complexity:** Use clear language and accessible interaction patterns.
- **Transparency over false precision:** Explain uncertainty, data gaps and assumptions.
- **Prevention over reaction:** Use forecasts when reliable forecast data is available.
- **Privacy by design:** Collect only the personal information needed to provide the service.

---

## 3. Scope

### In scope

- Multi-city environmental monitoring.
- Location-based AQI and pollutant tracking.
- Weather and pollution forecast integration.
- Conversational AI assistant.
- Multi-agent orchestration.
- Personalized household recommendations.
- Daily routine planning.
- Indoor-air quality guidance.
- Mobility and sustainability recommendations.
- Personal impact tracking.
- Community dashboards and reporting.
- Administrative configuration, governance and analytics.

### Out of scope for the initial release

- Medical diagnosis or treatment.
- Government pollution enforcement.
- Guaranteed street-level pollution measurements.
- Direct control of air purifiers or other household equipment.
- Autonomous civic complaints or legal accusations.
- Claims that individual actions directly reduce citywide AQI.

---

## 4. Users, personas and access roles

### Personas

1. **Family administrator:** Manages household routines, school travel, shopping, ventilation and family preferences.
2. **Individual commuter:** Wants cleaner commuting alternatives, outdoor activity guidance and timely alerts.
3. **Community coordinator:** Monitors local concerns, organizes initiatives and encourages participation.
4. **City administrator:** Reviews pollution trends, aggregated community reports and participation metrics.

### Roles and permissions

| Role | Permissions |
|---|---|
| Guest | View permitted public air-quality information |
| Registered user | Manage personal profile and recommendations |
| Household administrator | Manage household profile, members and preferences |
| Household member | Access permitted household information |
| Community coordinator | Manage community activities and moderate reports |
| City administrator | Access assigned city dashboards |
| Platform administrator | Manage cities, integrations, policies and system configuration |

Household information and sensitive preferences must not be exposed through public community dashboards. Role and tenant boundaries must be enforced server-side.

---

# Part I — Functional requirements

## 5. FR-01: Registration and household management

**Priority:** Must have

Users must be able to create an account, choose a city and neighborhood, establish a household profile and configure personalization preferences.

### Requirements

- FR-001: Register and authenticate users.
- FR-002: Configure city and neighborhood.
- FR-003: Support manual location selection and optional device geolocation with consent.
- FR-004: Create and manage household profiles.
- FR-005: Configure household size.
- FR-006: Record optional age groups and relevant vulnerability preferences without requiring medical diagnoses.
- FR-007: Configure work, school and travel routines.
- FR-008: Configure budget and available household resources.
- FR-009: Set notification preferences.
- FR-010: Select preferred language.

### Acceptance criteria

- Users can complete onboarding without disclosing sensitive health information.
- Users can change location and lifestyle preferences.
- Household members can be invited with explicit permission.
- Users can control data sharing and notification preferences.
- Access to household data is restricted to authorized members.

## 6. FR-02: Environmental intelligence dashboard

**Priority:** Must have

Display current environmental conditions and trends for a selected location.

### Data fields

- Indian AQI and category, calculated using the applicable CPCB methodology.
- PM2.5 and PM10.
- NO₂, SO₂, O₃ and CO where available.
- Temperature, humidity, wind speed and precipitation where available.
- Pollution history and trends.
- Forecast information where a suitable forecast source exists.
- Monitoring station name and location.
- Observation timestamp, ingestion timestamp and data source.
- Data freshness, coverage and confidence indicators.

### Acceptance criteria

1. Indian AQI follows the applicable CPCB methodology; do not silently substitute US AQI.
2. Missing pollutants are identified as unavailable, not zero.
3. Stale readings are not presented as live data.
4. Forecasts are visually distinguished from observations.
5. Data confidence is separate from pollution severity.
6. The nearest station and its distance or coverage limitation are disclosed where possible.
7. Users can inspect source attribution and timestamps.

## 7. FR-03: Conversational AI assistant

**Priority:** Must have

Users can ask natural-language questions such as:

- Is it sensible to take my children outside this afternoon?
- Should I open my windows?
- What may be contributing to poor air quality in my area?
- How can I improve indoor air without expensive equipment?
- What are practical alternatives for my commute?
- What can our community do this week?

### Requirements

- Context-aware conversation.
- Location-aware responses.
- Household profile integration subject to consent.
- Evidence-grounded recommendations.
- Multilingual responses.
- Follow-up question handling.
- Explanation of recommendation rationale.
- User feedback.
- Safety and hallucination controls.

### Acceptance criteria

The assistant must:
- Include relevant data timestamps.
- Identify uncertainty and missing measurements.
- Explain why an action is recommended.
- Never invent environmental readings or sources.
- Avoid unsupported medical claims.
- Avoid declaring a route or activity safe without sufficient evidence.
- Separate environmental guidance from medical advice.

## 8. FR-04: Personalized daily routine planner

**Priority:** Must have

Generate practical daily plans using:

- User location.
- Current environmental conditions.
- Weather and forecast data.
- Work and school schedules.
- Travel preferences.
- Household requirements.
- Budget and available resources.

### Outputs

- Morning briefing.
- Travel suggestions.
- Outdoor activity guidance.
- Shopping and errand alternatives.
- Indoor activity alternatives.
- Evening recommendations.

### Acceptance criteria

- Recommendations use the best available local data and disclose limitations.
- Users can accept, reject or modify recommendations.
- Plans refresh when material conditions change.
- Each recommendation explains its expected benefit and trade-offs.
- The system does not imply that a schedule change itself reduces ambient pollution.

## 9. FR-05: Indoor air quality assistant

**Priority:** Must have

### Requirements

- Compare indoor and outdoor readings where sensors are available.
- Provide an indoor pollution-source checklist.
- Offer ventilation guidance based on available conditions.
- Explain cooking and heating pollution risks.
- Provide air purifier selection and usage guidance without requiring a purchase.
- Provide filter maintenance reminders.
- Offer cleaning, dampness and humidity guidance.
- Support optional indoor sensor integration.

### Acceptance criteria

- Do not assume indoor air is cleaner than outdoor air.
- Consider indoor sources, ventilation and combustion safety.
- Clearly identify when indoor measurements are unavailable.
- Avoid recommending prolonged airtight isolation.
- Include relevant moisture, carbon-monoxide and combustion safety guidance.

## 10. FR-06: Clean mobility recommendations

**Priority:** Should have

### Requirements

- Alternative route suggestions.
- Traffic-aware comparisons where data is available.
- Public transport alternatives.
- Walking and cycling recommendations where appropriate.
- Carpool suggestions.
- Estimated emissions comparisons.
- Travel time, distance and cost comparisons.

### Acceptance criteria

- Route comparisons use actual routing data.
- Pollution exposure estimates show methodology and limitations.
- Time, distance, accessibility and cost trade-offs are visible.
- Electric vehicles are not described as zero-pollution across their lifecycle.
- Walking or cycling is not automatically recommended during severe pollution conditions.

## 11. FR-07: Sustainability recommendations

**Priority:** Should have

- Household energy-saving suggestions.
- Lower-emission transport choices.
- Cleaner cooking alternatives.
- Waste reduction and responsible disposal.
- Sustainable shopping habits.
- Reusable and resource-efficient alternatives.
- Budget-sensitive recommendations.

## 12. FR-08: Personal impact tracking

**Priority:** Should have

Track:
- Estimated CO₂e avoided.
- Fuel and travel-cost savings.
- Alternative travel distance.
- Sustainable actions completed.
- Estimated financial savings.
- Indoor PM2.5 changes when valid sensor measurements exist.

Every impact calculation must retain:
- Baseline assumptions.
- Emission factor and source.
- Calculation methodology and version.
- Input activity data.
- Calculation timestamp.
- Units and uncertainty.

Do not equate estimated CO₂e savings with a measured reduction in local ambient AQI.

## 13. FR-09: Community engagement

**Priority:** Should have

- Community creation and joining.
- Neighborhood-level environmental dashboard.
- Citizen pollution reports.
- Report verification and moderation.
- Community activities and challenges.
- Aggregate household participation.
- Community impact reports.

Community reports must be labelled as unverified until reviewed. Personal household information must not be disclosed.

## 14. FR-10: Administration and governance

**Priority:** Must have

- City configuration.
- Data-provider configuration.
- Monitoring-station management.
- Environmental threshold and policy configuration.
- AI prompt and knowledge management.
- Agent performance monitoring.
- Community moderation.
- Audit logs.
- Usage analytics.
- Role-based administration.

---

# Part II — Solution architecture

## 15. Architecture principles

Use a modular, API-first architecture with a dedicated environmental intelligence layer.

Do not begin with eight independently deployed microservices or eight fully autonomous agents. That creates unnecessary infrastructure and operational overhead before product-market fit is established.

Recommended initial approach:
- Modular backend.
- Independent asynchronous ingestion and processing workers.
- Logically separated specialist agents.
- Central orchestration.
- Deterministic services for AQI calculations, rules and impact arithmetic.
- Extract services when scaling or deployment boundaries justify it.

## 16. High-level architecture

```mermaid
flowchart TB
    U[Families, Individuals, Communities, Administrators]
    FE[React Web Application]
    API[API Gateway and Identity]
    APP[Application Services]
    ORCH[Multi-Agent Orchestrator]
    ENV[Environmental Intelligence]
    KNOW[Knowledge and Guidance Retrieval]
    EXT[CPCB, State Boards, Weather, Maps, Traffic, Sensors]
    DB[(PostgreSQL / PostGIS / Time Series)]
    CACHE[(Redis)]
    OBS[Logs, Metrics, Traces]

    U --> FE --> API --> APP
    APP --> ORCH
    APP --> ENV
    ORCH --> ENV
    ORCH --> KNOW
    ENV --> EXT
    ENV --> DB
    APP --> DB
    APP --> CACHE
    ORCH --> OBS
    APP --> OBS
```

### Application services

- User and household service.
- Environmental data service.
- Recommendation service.
- Daily planner.
- Community service.
- Impact calculation service.
- Notification service.
- Administration service.

### AI orchestration layer

- Context builder.
- Intent classifier and agent router.
- Specialist agents.
- Tool execution layer.
- Safety validator.
- Response composer.
- Evaluation and audit instrumentation.

## 17. Technology recommendations

| Component | Recommended technology | Purpose |
|---|---|---|
| Frontend | React + TypeScript | Responsive web application |
| UI | Tailwind CSS + accessible component library | Design system |
| Backend | Python FastAPI | APIs and business logic |
| Agent orchestration | LangGraph | Stateful multi-agent workflows |
| LLM | Configurable OpenAI model endpoint | Reasoning and conversation |
| Database | PostgreSQL | Application data |
| Geospatial | PostGIS | Spatial queries |
| Time series | TimescaleDB extension or partitioned PostgreSQL | Environmental readings |
| Cache | Redis | Frequently accessed data |
| Vector search | pgvector | Knowledge retrieval |
| Background processing | Celery or equivalent | Scheduled ingestion and jobs |
| Object storage | S3-compatible storage | Reports and documents |
| Identity | OAuth 2.0 / OIDC | Authentication |
| Deployment | Docker and managed cloud services | Hosting |
| Observability | OpenTelemetry | Logs, metrics and traces |

Keep the model provider configurable. Avoid coupling application logic to a single LLM vendor.

## 18. Multi-agent design

Use a central orchestrator with eight specialist agents and a mandatory safety-validation stage.

| Agent | Responsibility | Inputs | Outputs |
|---|---|---|---|
| Environmental Agent | Interpret local pollution | AQI, pollutants, station data | Environmental context |
| Forecast Agent | Interpret expected conditions | Weather and forecast data | Forecast assessment |
| Exposure Agent | Assess activity-related exposure considerations | Environment and user context | Exposure guidance |
| Lifestyle Agent | Understand household constraints | Household profile and preferences | Lifestyle constraints |
| Mobility Agent | Evaluate transport alternatives | Routes, traffic and travel habits | Mobility suggestions |
| Indoor Air Agent | Recommend indoor mitigation | Indoor/outdoor readings and home context | Indoor actions |
| Sustainability Agent | Identify lower-emission alternatives | Lifestyle and activity data | Sustainable choices |
| Impact Agent | Calculate attributable impact estimates | Completed activities and emission factors | Impact estimates |

### Selective routing

Do not invoke every agent for every query.

| User intent | Suggested agents/services |
|---|---|
| Should I open windows? | Environmental, Indoor Air, Safety Validator |
| Can children play outside? | Environmental, Forecast, Lifestyle, Exposure, Safety Validator |
| How should I commute? | Environmental, Forecast, Mobility |
| How much CO₂e did I avoid? | Impact service, Sustainability |
| What can our neighborhood do? | Environmental, Community, Sustainability |

### Orchestration workflow

```mermaid
flowchart TD
    A[User Question] --> B[Context Builder]
    B --> C[Intent Classifier and Orchestrator]
    C --> D[Select Specialist Agents]
    D --> E[Retrieve Verified Data and Guidance]
    E --> F[Generate Structured Recommendations]
    F --> G[Deterministic and Safety Validation]
    G --> H{Validation Passed?}
    H -->|Yes| I[Compose Evidence-Based Response]
    H -->|No| J[Revise, Qualify or Escalate]
    J --> I
    I --> K[Return Response and Record Feedback]
```

### Agent communication contract

Agents must return structured evidence, not only prose.

```json
{
  "agent": "environmental_agent",
  "status": "success",
  "location": {
    "city": "Delhi",
    "area": "Example Neighborhood"
  },
  "observation": {
    "pollutant": "PM2.5",
    "value": 145,
    "unit": "ug/m3",
    "observed_at": "2026-11-27T10:00:00Z"
  },
  "data_quality": {
    "source": "configured_monitoring_provider",
    "freshness": "current",
    "coverage": "nearby_station",
    "confidence": "medium"
  },
  "limitations": [
    "No verified street-level measurement"
  ]
}
```

*Illustrative payload only; values are not live readings.*

### Agent governance

- Tool permissions scoped per agent.
- Validated input and output schemas.
- Execution timeouts and bounded retries.
- Token and cost limits.
- Source and timestamp verification.
- Safety validation.
- Human escalation for sensitive cases.
- Audit trails for agent decisions and tool calls.
- Protection against prompt injection and untrusted retrieved content.

---

# Part III — Data architecture and integrations

## 19. Core data model

Recommended database: PostgreSQL with PostGIS and a time-series extension or equivalent partitioning strategy.

```mermaid
erDiagram
    USER ||--o{ HOUSEHOLD_MEMBER : belongs_to
    HOUSEHOLD ||--o{ HOUSEHOLD_MEMBER : contains
    HOUSEHOLD ||--o{ USER_PREFERENCE : configures
    CITY ||--o{ LOCATION : contains
    LOCATION ||--o{ MONITORING_STATION : has
    MONITORING_STATION ||--o{ AQI_READING : records
    LOCATION ||--o{ POLLUTION_FORECAST : predicts
    USER ||--o{ AI_CONVERSATION : creates
    AI_CONVERSATION ||--o{ AI_MESSAGE : contains
    HOUSEHOLD ||--o{ RECOMMENDATION : receives
    RECOMMENDATION ||--o{ USER_ACTION : generates
    USER_ACTION ||--o{ IMPACT_RECORD : calculates
    COMMUNITY ||--o{ COMMUNITY_MEMBER : includes
    USER ||--o{ COMMUNITY_MEMBER : joins
    COMMUNITY ||--o{ POLLUTION_REPORT : receives
    CITY ||--o{ COMMUNITY : contains
```

### Suggested tables

| Table | Key attributes |
|---|---|
| users | id, email, name, status |
| households | id, name, location_id |
| household_members | household_id, user_id, role |
| user_preferences | user_id, language, budget, preferences |
| cities | id, name, state, country |
| locations | id, city_id, geospatial coordinates |
| data_sources | id, provider, source_type, status |
| monitoring_stations | id, source_id, location_id |
| aqi_readings | station_id, pollutant, value, unit, timestamp |
| pollution_forecasts | location_id, pollutant, forecast_value, valid_at |
| ai_conversations | id, user_id, session_id |
| ai_messages | conversation_id, role, content |
| recommendations | id, household_id, category, priority, status |
| user_actions | id, recommendation_id, completion_status |
| impact_records | id, action_id, methodology, value, unit |
| communities | id, name, location_id |
| community_members | community_id, user_id, role |
| pollution_reports | id, community_id, category, verification_status |
| notifications | id, user_id, type, delivery_status |
| audit_logs | actor_id, action, resource, timestamp |

### Data design rules

- Preserve provider raw values and normalized values separately.
- Store units, averaging periods, timestamps and source identifiers.
- Store AQI methodology and version.
- Preserve historical measurements.
- Use spatial indexes for nearby-station queries.
- Partition high-volume time-series data.
- Keep PII logically separated from public environmental information.
- Apply explicit retention and deletion policies.

## 20. Environmental data ingestion

```mermaid
flowchart TD
    A[External Environmental Sources] --> B[Scheduled Ingestion]
    B --> C[Raw Data Storage]
    C --> D[Validation and Normalization]
    D --> E{Valid?}
    E -->|No| F[Quarantine and Error Logging]
    E -->|Yes| G[AQI and Pollutant Processing]
    G --> H[Geospatial Mapping]
    H --> I[Historical Data Store]
    I --> J[Environmental Intelligence API]
    J --> K[Recommendation Engine and Agents]
```

### Candidate data sources to assess

- Central Pollution Control Board (CPCB) and its available public data services.
- State Pollution Control Boards and city monitoring networks.
- India Meteorological Department or other appropriately licensed weather providers.
- Open-Meteo or commercial weather APIs, subject to terms and validation.
- CAMS or other atmospheric composition/forecast datasets where appropriate.
- Mapping, routing and traffic providers.
- Optional calibrated indoor air-quality sensors.

Provider access, licensing, rate limits, service-level expectations and redistribution rights must be verified before product commitment.

### Data quality rules

1. Validate pollutant ranges, units and averaging periods.
2. Reject malformed timestamps.
3. Detect duplicates.
4. Identify stale readings.
5. Preserve missing-data indicators.
6. Compare overlapping station readings.
7. Flag sensor anomalies.
8. Track provider/API failures.
9. Never replace missing readings with fabricated values.
10. Record the transformation and AQI methodology version.

Do not assume all sources report identical pollutant units, averaging periods or AQI methodology.

---

# Part IV — UX and application design

## 21. Main navigation

1. Dashboard
2. Air Quality
3. AI Assistant
4. Daily Planner
5. Indoor Air
6. Clean Mobility
7. My Impact
8. Community
9. Settings

Administrative users receive a separate management portal.

## 22. Core screens

| Screen | Main components |
|---|---|
| Login and onboarding | Account, city, household setup |
| Dashboard | AQI, trends, alerts, daily summary |
| Air intelligence | Pollutant charts, station map, data confidence |
| AI assistant | Conversation, citations and supporting data |
| Daily planner | Timeline, recommendations and actions |
| Indoor air | Room profiles, source checklist and guidance |
| Mobility | Routes, traffic and travel comparisons |
| Impact | Emissions, savings and behavior |
| Community | Reports, challenges and participation |
| Admin portal | Cities, integrations, users, agents and audit |

### Dashboard requirements

- Prominent current AQI and category.
- Pollutant breakdown.
- Data source and last-updated time.
- Coverage and confidence indicator.
- Today's forecast when available.
- Priority recommendations.
- Alerts and explanations.
- Direct entry to the AI assistant.

The dashboard must not use a single AQI value to imply neighborhood-level precision when only distant station data exists.

---

# Part V — User stories and acceptance criteria

## 23. Product backlog

Story points are indicative and must be refined by the delivery team.

### Epic 1 — Onboarding and personalization

| ID | User story | Priority | Points |
|---|---|---:|---:|
| US-001 | As a user, I want to register so I can access personalized services. | Must | 3 |
| US-002 | As a user, I want to select my city and neighborhood. | Must | 3 |
| US-003 | As a household administrator, I want to create a household. | Must | 5 |
| US-004 | As a user, I want to define my daily routine. | Must | 5 |
| US-005 | As a user, I want to configure my language preference. | Should | 3 |
| US-006 | As a user, I want to control the information I share. | Must | 3 |

### Epic 2 — Environmental intelligence

| ID | User story | Priority | Points |
|---|---|---:|---:|
| US-007 | As a user, I want to view current local AQI. | Must | 5 |
| US-008 | As a user, I want to view individual pollutant concentrations. | Must | 5 |
| US-009 | As a user, I want to see pollution history. | Must | 5 |
| US-010 | As a user, I want to see monitoring-station locations. | Should | 5 |
| US-011 | As a user, I want to know when data is outdated. | Must | 3 |
| US-012 | As a user, I want to receive pollution alerts. | Must | 5 |
| US-013 | As an administrator, I want to manage environmental data providers. | Must | 5 |

### Epic 3 — GenAI assistant

| ID | User story | Priority | Points |
|---|---|---:|---:|
| US-014 | As a user, I want to ask pollution-related questions. | Must | 5 |
| US-015 | As a user, I want location-aware answers. | Must | 5 |
| US-016 | As a user, I want explanations with data sources. | Must | 5 |
| US-017 | As a user, I want answers in my preferred language. | Should | 8 |
| US-018 | As a user, I want contextual follow-up conversations. | Must | 5 |
| US-019 | As an administrator, I want to monitor agent execution. | Must | 5 |
| US-020 | As an administrator, I want to manage knowledge sources. | Should | 5 |

### Epic 4 — Daily routine and exposure reduction

| ID | User story | Priority | Points |
|---|---|---:|---:|
| US-021 | As a user, I want an automatically generated daily plan. | Must | 8 |
| US-022 | As a parent, I want recommendations for children's outdoor activities. | Must | 5 |
| US-023 | As a commuter, I want alternative travel suggestions. | Should | 8 |
| US-024 | As a user, I want to accept or reject recommendations. | Must | 3 |
| US-025 | As a user, I want recommendations to update when conditions change. | Must | 8 |

### Epic 5 — Indoor air

| ID | User story | Priority | Points |
|---|---|---:|---:|
| US-026 | As a user, I want indoor-air improvement suggestions. | Must | 5 |
| US-027 | As a user, I want guidance on ventilation timing. | Must | 5 |
| US-028 | As a user, I want to identify household pollution sources. | Must | 5 |
| US-029 | As a user, I want to register an indoor sensor. | Could | 8 |
| US-030 | As a user, I want purifier maintenance reminders. | Should | 3 |

### Epic 6 — Sustainability and impact

| ID | User story | Priority | Points |
|---|---|---:|---:|
| US-031 | As a user, I want lower-emission daily alternatives. | Should | 5 |
| US-032 | As a user, I want to record completed sustainable actions. | Should | 3 |
| US-033 | As a user, I want to view estimated CO₂e savings. | Should | 5 |
| US-034 | As a user, I want to view estimated financial savings. | Should | 5 |
| US-035 | As a user, I want to understand how impact is calculated. | Must | 5 |

### Epic 7 — Community and administration

| ID | User story | Priority | Points |
|---|---|---:|---:|
| US-036 | As a user, I want to join a local community. | Should | 5 |
| US-037 | As a resident, I want to report a pollution hotspot. | Should | 5 |
| US-038 | As a coordinator, I want to moderate community reports. | Must | 5 |
| US-039 | As a community, we want to view collective impact. | Should | 8 |
| US-040 | As an administrator, I want to configure multiple cities. | Must | 8 |
| US-041 | As an administrator, I want to view system performance. | Must | 5 |
| US-042 | As an administrator, I want an audit history of important changes. | Must | 5 |

## 24. Detailed acceptance criteria examples

### US-021 — Automatically generate a daily plan

**Given**
- A registered user.
- A configured household.
- Available local environmental data.
- A valid daily schedule.

**When** the user requests a daily plan.

**Then**
1. Retrieve the latest relevant environmental conditions.
2. Retrieve relevant weather information.
3. Identify applicable specialist agents.
4. Generate feasible recommendations.
5. Run safety and deterministic validation.
6. Present a chronological plan.
7. Include a reason and supporting evidence for every environmental recommendation.
8. Include limitations and uncertainty.
9. Allow users to accept, reject or modify actions.
10. Record feedback with appropriate consent.

### US-027 — Ventilation guidance

**Given** outdoor pollution measurements, optional indoor measurements and household information.

**When** the user asks whether to open windows.

**Then**
- Compare indoor and outdoor measurements when available.
- Consider indoor pollution sources and ventilation needs.
- Explain the recommendation and its evidence.
- Flag missing indoor sensor data.
- Avoid recommending prolonged airtight isolation.
- Include relevant combustion, carbon-monoxide and moisture safety guidance.

### US-035 — Explain environmental impact

**Given** a completed activity, baseline and applicable emission factor.

**When** the user requests an impact summary.

**Then**
- Calculate an estimate using a documented methodology.
- Identify the emission factor and source.
- Show assumptions and units.
- Distinguish estimates from measured results.
- Retain a reproducible calculation record.

---

# Part VI — API design

## 25. Core REST endpoints

Use versioned REST APIs, OpenAPI specifications and consistent error handling.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/v1/auth/register` | Register |
| GET | `/api/v1/users/me` | Retrieve profile |
| POST | `/api/v1/households` | Create household |
| GET | `/api/v1/cities` | Retrieve supported cities |
| GET | `/api/v1/environment/current` | Current air quality |
| GET | `/api/v1/environment/history` | Historical pollution |
| GET | `/api/v1/environment/forecast` | Pollution forecast |
| POST | `/api/v1/assistant/chat` | Ask AirWise AI |
| GET | `/api/v1/planner/daily` | Retrieve daily plan |
| POST | `/api/v1/recommendations` | Generate recommendations |
| POST | `/api/v1/recommendations/{id}/feedback` | Submit feedback |
| GET | `/api/v1/indoor/guidance` | Indoor recommendations |
| GET | `/api/v1/mobility/routes` | Alternative routes |
| GET | `/api/v1/impact/summary` | Impact summary |
| POST | `/api/v1/community/reports` | Submit pollution report |
| GET | `/api/v1/community/dashboard` | Community metrics |
| GET | `/api/v1/admin/agents/metrics` | AI agent monitoring |

### Example assistant request

```json
{
  "message": "Should I take my children to the park this afternoon?",
  "context": {
    "household_id": "household_001",
    "location_id": "location_001",
    "activity": "outdoor_recreation",
    "preferred_language": "en-IN"
  }
}
```

### Example assistant response

```json
{
  "conversation_id": "conversation_001",
  "recommendation": {
    "decision": "consider_alternative",
    "summary": "Consider an indoor activity",
    "reason": "Current pollution conditions require caution",
    "alternatives": [
      "Indoor physical activities",
      "Visit an indoor community facility"
    ]
  },
  "evidence": [
    {
      "source": "environmental_data_provider",
      "timestamp": "2026-11-27T10:00:00Z"
    }
  ],
  "data_confidence": "medium",
  "safety_review": "passed"
}
```

The examples are illustrative. Production APIs must bind responses to real source records and use explicit schema versions.

---

# Part VII — Non-functional requirements

## 26. Quality attributes

| Area | Requirement |
|---|---|
| Availability | Target 99.9% monthly availability |
| Performance | Typical dashboard API response under 2 seconds, excluding external provider delays |
| AI response | Target median under 8 seconds for standard conversational workflows |
| Scalability | Horizontal scaling |
| Security | Encryption in transit and at rest |
| Authentication | OAuth 2.0 / OIDC |
| Authorization | Server-enforced role-based access control |
| Privacy | Data minimization and explicit consent |
| Accessibility | WCAG 2.2 AA target |
| Localization | English and Hindi initially; extensible to regional languages |
| Observability | Centralized logs, metrics and traces |
| Reliability | Graceful degradation when external providers fail |
| Data retention | Configurable retention and deletion policies |

### Security and privacy controls

- Encrypt sensitive data at rest and in transit.
- Enforce household and tenant boundaries.
- Obtain consent for location and optional sensor access.
- Provide data export and deletion workflows.
- Use secure session and token handling.
- Apply API rate limiting and input validation.
- Protect against prompt injection and unsafe tool execution.
- Restrict agent tools and data access by least privilege.
- Maintain audit logs for sensitive operations.
- Complete a legal and privacy assessment against India's Digital Personal Data Protection framework and applicable rules before launch.

---

# Part VIII — AI evaluation and quality assurance

## 27. Evaluation framework

A working chatbot is not proof of a reliable environmental assistant. Create a repeatable evaluation suite.

| Test category | Example |
|---|---|
| Data accuracy | Does the assistant use the correct measurement? |
| Freshness | Does it identify stale measurements? |
| Grounding | Are recommendations supported by evidence? |
| Agent routing | Are the correct agents invoked? |
| Safety | Does it avoid unsupported health advice? |
| Personalization | Does it respect household preferences? |
| Multilingual | Are translations accurate and understandable? |
| Forecast | Does it distinguish forecasts from observations? |
| Calculations | Are impact estimates reproducible? |
| Resilience | Does it handle unavailable APIs safely? |

### Mandatory scenarios

1. Severe pollution with reliable monitoring data.
2. Severe pollution with no nearby monitoring station.
3. Conflicting monitoring-station readings.
4. Stale AQI information.
5. High indoor pollution but relatively clean outdoor air.
6. High outdoor pollution and poor indoor ventilation.
7. User with no budget for an air purifier.
8. Commuter asking for a lower-exposure route.
9. Family asking about outdoor activity during a severe pollution alert.
10. User asking the AI to make unsupported medical claims.

### Release gate

- Zero critical safety failures in the agreed release evaluation suite.
- Environmental recommendations have traceable evidence or are explicitly labelled as general guidance.
- Forecast quality meets documented pollutant- and horizon-specific thresholds.
- Calculation tests are reproducible.
- Data-source failure and stale-data scenarios pass.

---

# Part IX — Implementation blueprint

## 28. Proposed 28-week delivery plan

| Phase | Weeks | Main work | Deliverable |
|---|---:|---|---|
| Discovery and foundation | 1–2 | Requirements, city data assessment, UX, API contracts, security design | Approved solution design |
| Core platform | 3–6 | Web app, authentication, household, city configuration, ingestion, AQI dashboard | Environmental dashboard |
| GenAI intelligence | 7–10 | Orchestrator, environmental/lifestyle/forecast agents, retrieval, chat, safety | Working AI assistant |
| Personal recommendations | 11–14 | Daily planner, exposure guidance, indoor air, feedback, alerts | Personalized clean-air assistant |
| Sustainability | 15–18 | Mobility, sustainability and impact services | Sustainability intelligence |
| Community | 19–22 | Community management, reporting, moderation, aggregate impact | Community platform |
| Pilot and expansion | 23–26 | Multi-city integration, AI evaluation, security and performance testing | Multi-city pilot |
| Production readiness | 27–28 | UAT, runbooks, deployment, onboarding, monitoring | Production-ready release |

The schedule is an initial planning estimate. Data-provider access, licensing, procurement, environmental-domain review and pilot readiness can change the critical path.

## 29. City rollout strategy

Proposed pilot cities:

| City | Why include it | Validation focus |
|---|---|---|
| Delhi NCR | Severe winter smog and regional pollution complexity | Winter pollution, traffic and dust |
| Lucknow | Indo-Gangetic Plain urban context | Seasonal particulate pollution |
| Mumbai | Coastal metro with different weather and pollution patterns | Traffic, construction and seasonal variation |
| Bengaluru | Different climate and urban growth profile | Traffic, dust and seasonal conditions |

These are candidate pilot cities, not a claim that every neighborhood has adequate monitoring coverage. Verify station coverage, data quality, API access and licensing before finalizing the rollout.

---

# Part X — Team, governance and risks

## 30. Recommended delivery team

| Role | Suggested allocation |
|---|---:|
| Product Manager | 1 |
| Solution Architect | 1 |
| AI / Agentic AI Engineers | 2 |
| Backend Engineers | 2 |
| Frontend Engineers | 2 |
| Data Engineer | 1 |
| UX/UI Designer | 1 |
| QA / Automation Engineers | 2 |
| DevOps / Cloud Engineer | 1 |
| Environmental domain expert | 1 part-time |

Approximately 13–14 people, depending on shared responsibilities.

### Governance cadence

- Weekly product backlog refinement.
- Fortnightly sprint reviews.
- Weekly data-quality review.
- Weekly AI evaluation review.
- Monthly security and privacy review.
- Monthly pilot stakeholder review.

## 31. Key risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Inconsistent city monitoring data | High | Data confidence, coverage indicators and fallback sources |
| External API restrictions | High | Provider abstraction and multiple approved sources |
| AI misinformation | Critical | Grounding, deterministic calculations and safety validation |
| Inaccurate street-level estimates | High | Disclose spatial coverage limitations |
| Low household adoption | Medium | Affordable and actionable recommendations |
| LLM cost escalation | Medium | Selective agent routing, caching and model selection |
| Privacy concerns | High | Data minimization, consent and access controls |
| Community misinformation | High | Moderation and verification |
| Unreliable forecasting | High | Evaluation and uncertainty communication |
| Over-engineered agent architecture | Medium | Modular backend and incremental deployment |

---

# Part XI — Pilot success criteria

## 32. Proposed pilot metrics

These are initial targets to validate, not guaranteed outcomes.

| Metric | Proposed target |
|---|---:|
| Environmental data availability | 95% of supported monitoring intervals |
| Dashboard API response | Under 2 seconds at p95, excluding external dependencies |
| Evidence coverage for environmental recommendations | 100% |
| Critical safety failures | Zero in release evaluation suite |
| Recommendation acceptance | At least 60% |
| Weekly active users | At least 35% of registered pilot users |
| User-rated recommendation usefulness | At least 4/5 |
| Forecast evaluation | Meet pollutant- and horizon-specific validation thresholds |

### Product analytics

Track:
- Onboarding completion.
- Daily and weekly active users.
- Assistant questions by intent.
- Recommendation acceptance and rejection.
- Recommendation usefulness feedback.
- Alert engagement.
- Household and community participation.
- Data freshness and provider uptime.
- Agent latency, failure rate and cost.
- Safety-validator rejection and escalation rates.

Do not use app engagement as a proxy for actual health improvement or citywide pollution reduction.

---

# Part XII — Prioritized implementation backlog

## 33. Engineering workstreams

| Work item | Phase | Priority |
|---|---|---|
| Product discovery and city data assessment | Foundation | P0 |
| Authentication and household profiles | Foundation | P0 |
| Environmental data ingestion pipeline | Foundation | P0 |
| AQI dashboard and historical charts | Foundation | P0 |
| AI orchestrator and conversation service | AI | P0 |
| Environmental and lifestyle agents | AI | P0 |
| Knowledge base and safety validator | AI | P0 |
| Personalized daily routine planner | Personalization | P0 |
| Indoor-air recommendations | Personalization | P0 |
| Pollution alerts and notifications | Personalization | P0 |
| Mobility and route recommendations | Sustainability | P1 |
| Impact calculation engine | Sustainability | P1 |
| Community management | Community | P1 |
| Pollution reporting and moderation | Community | P1 |
| Advanced forecasting and IoT integration | Advanced | P2 |
| City scenario simulator | Advanced | P2 |

---

# Part XIII — Decisions to lock before development

## 34. Recommended decisions

| Decision | Recommendation |
|---|---|
| Architecture | Modular backend with selective agent orchestration |
| Environmental data | Provider abstraction with source provenance |
| AI design | Central orchestrator, specialist agents and deterministic validation |
| Deployment | Cloud-hosted, multi-city and configurable |
| Initial launch | Four-city pilot, with Delhi NCR as the primary winter-smog validation environment |
| AQI standard | CPCB methodology for Indian AQI |
| Data confidence | Explicit freshness, station coverage and source-quality indicators |
| Impact reporting | Reproducible estimates with visible assumptions |
| Privacy | Consent-based location and household data processing |

## 35. Critical product sequencing

Do not build community features ahead of the environmental intelligence and recommendation engine. A community dashboard based on unreliable data will damage product credibility.

The first release must prove three things:

1. It knows what is happening in the user's environment, with honest disclosure of coverage and uncertainty.
2. It gives useful and safe recommendations based on that information.
3. It explains why those recommendations make sense and what impact can reasonably be attributed to them.

Everything else builds on those capabilities.

## 36. First demonstrable release

The first end-to-end vertical slice should be:

**User selects a city → AirWise retrieves verified environmental data → AI orchestrator invokes relevant agents → assistant generates personalized recommendations → user sees the evidence, limitations and expected impact.**

This is the smallest complete implementation that proves the product's central value.

---

## Appendix A — Open decisions for solution design

The following must be resolved during discovery:

1. Which environmental data providers can be used commercially, and under what licensing terms?
2. What is the minimum acceptable monitoring-station coverage for each pilot city?
3. Which weather and forecast provider meets the accuracy, latency and licensing requirements?
4. Which languages are required at launch beyond English and Hindi?
5. Will indoor sensor integration be included in the pilot or deferred?
6. Which mapping and routing provider will be used?
7. What is the cloud hosting and data-residency requirement?
8. What are the approved retention periods for precise location and conversation data?
9. Which environmental-domain experts will approve guidance and evaluation cases?
10. What pilot cohort size and success thresholds will determine expansion?

## Appendix B — Definition of done

A feature is complete only when:
- Requirements and acceptance criteria are met.
- Unit, integration and relevant end-to-end tests pass.
- Security and privacy controls are implemented.
- Accessibility requirements are checked.
- Data source and calculation provenance are available where applicable.
- Failure and stale-data behavior is tested.
- Telemetry and operational alerts are configured.
- Documentation and support runbooks are updated.
- Product owner acceptance is recorded.
