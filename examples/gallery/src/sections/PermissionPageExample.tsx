import { useState } from "react";
import { Button, PermissionPage, type PermissionKind } from "tempest-react-sdk";
import { Example } from "../Example";

const KINDS: { kind: PermissionKind; label: string }[] = [
    { kind: "camera", label: "Câmera" },
    { kind: "microphone", label: "Microfone" },
    { kind: "geolocation", label: "Localização" },
    { kind: "notifications", label: "Notificações" },
];

/**
 * Live `PermissionPage` for each of the four permissions.
 *
 * The page asks the real browser: allow once and the box shows the children;
 * block it in the site settings and the box shows this browser's steps.
 */
export function PermissionPageExample() {
    const [kind, setKind] = useState<PermissionKind>("camera");
    return (
        <Example
            id="permission-page"
            title="PermissionPage — explicar, pedir e tratar a recusa"
            note="Pede de verdade a este navegador. Bloqueie nas configurações do site para ver os passos de liberação; libere e a caixa volta sozinha."
            code={`<PermissionPage
  permission="camera"
  rationale="Precisamos da câmera para ler o QR do ingresso."
  onGranted={() => console.info("liberada")}
>
  <Scanner />
</PermissionPage>`}
        >
            <div style={{ display: "grid", gap: 12 }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {KINDS.map((item) => (
                        <Button
                            key={item.kind}
                            size="sm"
                            variant={item.kind === kind ? "primary" : "soft"}
                            aria-pressed={item.kind === kind}
                            onClick={() => setKind(item.kind)}
                        >
                            {item.label}
                        </Button>
                    ))}
                </div>
                <div
                    data-testid="permission-page-demo"
                    style={{
                        border: "1px solid var(--tempest-border)",
                        borderRadius: 12,
                        minHeight: 320,
                        display: "flex",
                    }}
                >
                    <PermissionPage key={kind} permission={kind}>
                        <p style={{ margin: "auto", padding: 24 }}>
                            Permissão concedida — aqui entra a tela que usa o recurso.
                        </p>
                    </PermissionPage>
                </div>
            </div>
        </Example>
    );
}
