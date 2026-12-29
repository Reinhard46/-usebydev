# Deployment checks and recovery

In **Admin → Deployments**, use **View checks** to see monitored releases across all dates. The date picker still controls the activity chart. Choosing **Back** returns to your previous filters.

- **Healthy** means the last check received the expected public HTML for that release. Checks look for the page marker and revision. They do not run client-side JavaScript, test forms or judge the design.
- **Rechecking** means the server will try again before raising an alert.
- **Needs attention** groups unresolved publishing failures and lists persistent health failures. An owner also sees notices under project notifications. Recovery clears the open issue and preserves the historical attempts.
- For a Studio site you own, open the live release to see its most recent verified alternative, or choose a specific verified release marked **Previous**. **Restore v…** immediately switches the public site to the named version and keeps the latest draft. A newer publication invalidates an already-open restore action.

## What runs automatically

Temporary storage contention can trigger up to two additional write attempts. A conflict, a permission failure or a validation error does not trigger an automatic retry. A Studio retry checks the live version, draft version and release history again.

After publishing, the server checks the public page. It schedules healthy releases for another check after five minutes. It checks again after 15 seconds for the first two failures and after a minute for continuing failures. Three consecutive failures open an alert. A successful check clears it.

Automatic rollback is limited to a new Studio release within ten minutes of publishing, before its first successful check. Three consecutive local checks must confirm broken published content. The immediately preceding live version must have passed its checks and still render successfully. The server verifies the active release inside the same database transaction as the switch. A timeout, redirect, host outage or revision mismatch alone cannot trigger a rollback. An intentional unpublish ends the chain. Restores and automatic rollbacks are checked again and never trigger a rollback loop.

Website releases use a different permanent address for each distinct publication. An older URL keeps serving its original revision. Monitoring raises an alert for an unavailable URL. Reopen the source project to publish a failed Website upload again.

## Operation

The background worker runs in the Next.js Node server and uses the configured application origin. It runs independently of the dashboard. It polls the SQLite schedule every 15 seconds. Timings depend on server availability and queue size. Due checks resume after a restart. A sleeping or request-only host cannot guarantee these intervals. Checks from the same server cannot report a complete server outage while the process is down.

The page refreshes every 30 seconds while visible, unless paused or reviewing a release. Pausing this view leaves the background checks running. The local dashboard on port 4321 shows the signed-in owner's deployment records in read-only mode. Open the owner dashboard to publish, retry or restore. Without a verified connection the preview shows no counts. A successful request with no deployments shows an empty history.
