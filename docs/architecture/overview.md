# Architecture

HookFlow is two processes around one database. The API accepts events and never calls a customer's server. The worker sends webhooks and has no public port. The dashboard is a normal client of the API.

```mermaid
flowchart TD
  subgraph outside [Customers]
    app[Their application<br/>with the Node.js SDK]
    people[Their team]
    endpoint[Their endpoint]
  end
  subgraph hookflow [HookFlow]
    dashboard[Dashboard<br/>Next.js]
    api[API<br/>NestJS]
    pg[(PostgreSQL<br/>source of truth)]
    subgraph worker [Worker, any number of them]
      publisher[Outbox publisher]
      delivery[Delivery]
      recovery[Recovery sweep]
    end
    redis[(Redis<br/>BullMQ queue)]
  end
  app -->|API key| api
  people --> dashboard -->|access token| api
  api -->|event and outbox row<br/>in one transaction| pg
  pg --> publisher --> redis --> delivery
  delivery -->|signed POST| endpoint
  delivery -->|result, and the next try| pg
  recovery -->|finds what a crash left behind| pg
```

Prometheus and Grafana [watch both processes](observability.md).

| Page                                | Answers                                                  |
| ----------------------------------- | -------------------------------------------------------- |
| [Event ingestion](ingestion.md)     | What does a 202 promise? How are repeated requests safe? |
| [Delivery](delivery.md)             | What is sent, how is it signed, what counts as success?  |
| [Reliability](reliability.md)       | What happens when a receiver, a worker or Redis fails?   |
| [Security](security.md)             | How are private networks, secrets and limits handled?    |
| [Authentication](authentication.md) | Who may do what? How do sessions work?                   |
| [Database](database.md)             | Which tables, keys and indexes, and why?                 |
| [Dashboard](dashboard.md)           | How does it sign in, update and count?                   |
| [Observability](observability.md)   | Which metrics and alerts exist?                          |
| [Testing](testing.md)               | What is tested, and how does it behave under load?       |
| [Performance](performance.md)       | How heavy and how smooth is the dashboard?               |

## Rules the design depends on

- **PostgreSQL is the source of truth.** Redis can lose everything without losing an event.
- **Outbox.** The API stores the event and its outbox row in one transaction, then returns 202. It never calls customer endpoints or depends on Redis to accept an event.
- **At-least-once delivery.** Duplicates are possible, so receivers deduplicate on the event ID. HookFlow never claims exactly-once.
- **Endpoint URLs are hostile input.** The IP address is validated when the connection is made, not only when the URL is saved, so DNS rebinding cannot reach private networks.
- **Every query is scoped to a tenant.**
