import { connectAuditContextMiddleware } from "@/features/channel-connect/api/audit-context"
import {
  type ConnectActionResultWire,
  connectActionResultSchemaDefault,
} from "@/features/channel-connect/schema"
import { authorizedAPI } from "@/orpc"
import { connectInstagramAccount } from "../actions/connect-account"
import { selectAccountRequest } from "../schema/action"

/**
 * Instagram picker's connect transport, same contract as Messenger's: the signed-in user authorizes the call, the
 * workspace and user token come only from that login's `ConnectSession` row
 * (server-side, never the body), and every failure is a typed outcome in the
 * 200 response rather than a 500 the batch cannot classify. Server actions
 * are serialized per browser by Next, which is why the batch posts here
 * instead.
 */
export const integrationInstagramConnectAPIs = {
  connectInstagramAccountAPI: authorizedAPI
    .route({
      method: "POST",
      path: "/channels/instagram/connect",
      summary:
        "Connect the Instagram account from the pending direct-login session",
      tags: ["Integrations"],
    })
    .input(selectAccountRequest)
    .use(connectAuditContextMiddleware)
    .output(connectActionResultSchemaDefault)
    .handler(
      ({ input, context }): Promise<ConnectActionResultWire> =>
        connectInstagramAccount({
          userId: context.user.id,
          sessionId: input.sessionId,
          igId: input.igId,
        }),
    ),
}
