import { decodeErrorResult } from "viem";
import { dufyNftAbi } from "../abi";



/** Map decoded contract error to a French message. */
function _formatDecodedError(errorName: string, args: unknown[]): string {
    switch (errorName) {
        case "NotTokenOwner":
            return `Vous n'êtes pas le propriétaire du token #${args[0]?.toString() ?? "?"}.`;
        case "NotListed":
            return `Le token #${args[0]?.toString() ?? "?"} n'est pas en vente.`;
        case "NotSeller":
            return `Vous n'êtes pas le vendeur du token #${args[0]?.toString() ?? "?"}.`;
        case "WrongPrice":
            return `Prix incorrect pour le token #${args[0]?.toString() ?? "?"} (attendu: ${args[1]?.toString() ?? "?"}, reçu: ${args[2]?.toString() ?? "?"}).`;
        case "TransferFailed":
            return "Le transfert d'ETH a échoué.";
        default:
            return `${errorName}${args?.length ? `: ${args.join(", ")}` : ""}`;
    }
}

/** Decode contract revert data into a readable French message. */
export default function getReadableError(err: unknown): string {
    console.log("getReadableError: ", err);
    if (err == null) return "";

    /**@todo: need to review the type declaration, but this is done to satisfy tsserver */
    const e = err as {
        cause?: { data?: unknown; raw?: `0x${string}`; errorName?: string; args?: unknown[] };
        data?: { data?: `0x${string}`; errorName?: string; args?: unknown[] };
        raw?: `0x${string}`;
        shortMessage?: string;
        message?: string;
    };

    // Use already-decoded error (viem ContractFunctionRevertedError.data)
    const decoded = e.data ?? (e.cause as { errorName?: string; args?: unknown[] } | undefined);
    if (decoded?.errorName && Array.isArray(decoded.args)) {
        const msg = _formatDecodedError(decoded.errorName, decoded.args);
        if (msg) return msg;
    }

    /**@todo: need to review the type declaration, but this is done to satisfy tsserver */
    // Raw revert data: from .raw or .cause.raw or .data.data
    const raw =
        (e as { raw?: `0x${string}` }).raw ??
        (e.cause as { raw?: `0x${string}` } | undefined)?.raw ??
        (e.data as { data?: `0x${string}` } | undefined)?.data ??
        (e.cause as { data?: `0x${string}` } | undefined)?.data;
    if (raw && typeof raw === "string" && raw.startsWith("0x") && raw.length > 10) {
        try {
            const result = decodeErrorResult({
                abi: dufyNftAbi as readonly unknown[] as import("viem").Abi,
                data: raw as `0x${string}`,
            });
            return _formatDecodedError(result.errorName, result.args ?? []);
        } catch {
            // decode failed, fall through
        }
    }

    // Friendly fallback when node only returns "Internal error"
    const msg = e.shortMessage ?? (e as { message?: string }).message ?? "";
    if (typeof msg === "string" && msg.includes("Internal error")) {
        return "Le contrat a refusé l'appel. Vérifiez que vous êtes le propriétaire du token pour « Mettre en vente », ou que le token est en vente et que le prix est correct pour « Acheter ».";
    }

    return msg || String(err);
}

