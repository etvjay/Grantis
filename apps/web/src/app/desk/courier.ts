import { createStudioClient, type StudioClient } from "@grantis-stellar/sdk/studio";
import { courierSigner } from "../../wallets/courier";

/**
 * For steps that need nobody's permission, such as sending an overdue refund or delivering a payment
 * Circle has attested. The page does them with a throwaway test account that only pays the fee.
 */
export async function courierClient(contractId?: string): Promise<StudioClient> {
  return createStudioClient({ signer: await courierSigner(), contractId });
}
