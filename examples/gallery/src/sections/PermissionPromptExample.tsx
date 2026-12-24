import { useState } from "react";
import {
    Button,
    ModalsProvider,
    PermissionPrompt,
    usePermissionPrompt,
    type PermissionDriver,
    type PermissionKind,
    type PermissionPromptOutcome,
    type PermissionStatus,
} from "tempest-react-sdk";
import { Example } from "../Example";

const KINDS: { kind: PermissionKind; label: string }[] = [
    { kind: "camera", label: "Câmera" },
    { kind: "microphone", label: "Microfone" },
    { kind: "geolocation", label: "Localização" },
    { kind: "notifications", label: "Notificações" },
];

/** Stand-in for a permission the person already blocked, so its variant can be seen. */
const BLOCKED: PermissionDriver = {
    get: async () => "denied",
    request: async () => "denied",
};

function AskButtons() {
    const { ask } = usePermissionPrompt();
    const [answer, setAnswer] = useState("—");
    return (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            {KINDS.map((item) => (
                <Button
                    key={item.kind}
                    size="sm"
                    variant="soft"
                    onClick={() =>
                        void ask(item.kind).then(
                            (status) => setAnswer(`${item.label}: ${status}`),
                            (error: Error) => setAnswer(`${item.label}: ${error.message}`),
                        )
                    }
                >
                    {item.label}
                </Button>
            ))}
            <output data-testid="permission-prompt-answer">{answer}</output>
        </div>
    );
}

/**
 * Live `PermissionPrompt`: through `usePermissionPrompt` against the real browser, and
 * controlled with a driver that answers `denied`, for the blocked variant.
 */
export function PermissionPromptExample() {
    const [blocked, setBlocked] = useState(false);
    const [ended, setEnded] = useState<[PermissionStatus, PermissionPromptOutcome] | null>(null);
    return (
        <Example
            id="permission-prompt"
            title="PermissionPrompt — explicar antes do diálogo do navegador"
            note="Folha de baixo no celular, diálogo central no desktop. 'Agora não', o fundo e Esc fecham sem chamar o navegador."
            code={`const { ask } = usePermissionPrompt();
const status = await ask("camera", {
  title: "Escanear o ingresso",
  rationale: "A câmera só fica ligada enquanto você lê o código.",
});`}
        >
            <div style={{ display: "grid", gap: 12 }}>
                <ModalsProvider>
                    <AskButtons />
                </ModalsProvider>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                    <Button size="sm" variant="outline" onClick={() => setBlocked(true)}>
                        Ver a variante bloqueada
                    </Button>
                    {ended && <output>{ended.join(" · ")}</output>}
                </div>
                <PermissionPrompt
                    permission="camera"
                    driver={BLOCKED}
                    open={blocked}
                    onClose={() => setBlocked(false)}
                    onResult={(status, outcome) => setEnded([status, outcome])}
                />
            </div>
        </Example>
    );
}
