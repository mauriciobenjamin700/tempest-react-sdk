import { useState } from "react";
import { Trash } from "lucide-react";
import {
    Button,
    ConfirmDialog,
    DropdownMenu,
    Input,
    Modal,
    Popover,
    useToast,
} from "tempest-react-sdk";
import { Example } from "../Example";

export function ModalSection() {
    const [open, setOpen] = useState(false);
    const [confirm, setConfirm] = useState(false);
    const [loading, setLoading] = useState(false);
    const [layered, setLayered] = useState(false);
    const [nested, setNested] = useState(false);
    const [notice, setNotice] = useState(false);
    const toast = useToast();

    async function handleConfirm(): Promise<void> {
        setLoading(true);
        await new Promise((r) => setTimeout(r, 800));
        setLoading(false);
        setConfirm(false);
        toast.success("Registro removido");
    }

    return (
        <section className="gallery-section" id="modal">
            <h3>Modal, ConfirmDialog, Toast</h3>
            <p className="description">
                Portal-rendered, lock de scroll, Esc fecha, slot de footer. Toasts agrupados por
                variant.
            </p>

            <Example
                title="Modal e ConfirmDialog"
                note="Esc e click no backdrop fecham. No ConfirmDialog, enquanto loading, nada fecha: Esc, backdrop e × ficam travados até a ação terminar."
                code={`<Button onClick={() => setOpen(true)}>Abrir Modal</Button>
<Button variant="danger" onClick={() => setConfirm(true)}>
    Excluir item (Confirm)
</Button>

<Modal
    open={open}
    onClose={() => setOpen(false)}
    title="Editar perfil"
    footer={
        <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
                Cancelar
            </Button>
            <Button onClick={() => setOpen(false)}>Salvar</Button>
        </>
    }
>
    <p>Conteúdo do modal. Esc fecha. Click no backdrop fecha.</p>
</Modal>

<ConfirmDialog
    open={confirm}
    title="Excluir registro?"
    description="Essa ação não pode ser desfeita."
    variant="danger"
    confirmLabel="Excluir"
    confirmIcon={<Trash size={16} />}
    loading={loading}
    onConfirm={handleConfirm}
    onCancel={() => setConfirm(false)}
/>`}
            >
                <div className="gallery-row">
                    <Button onClick={() => setOpen(true)}>Abrir Modal</Button>
                    <Button variant="danger" onClick={() => setConfirm(true)}>
                        Excluir item (Confirm)
                    </Button>
                </div>

                <Modal
                    open={open}
                    onClose={() => setOpen(false)}
                    title="Editar perfil"
                    footer={
                        <>
                            <Button variant="secondary" onClick={() => setOpen(false)}>
                                Cancelar
                            </Button>
                            <Button onClick={() => setOpen(false)}>Salvar</Button>
                        </>
                    }
                >
                    <p>Conteúdo do modal. Esc fecha. Click no backdrop fecha.</p>
                </Modal>

                <ConfirmDialog
                    open={confirm}
                    title="Excluir registro?"
                    description="Essa ação não pode ser desfeita."
                    variant="danger"
                    confirmLabel="Excluir"
                    confirmIcon={<Trash size={16} />}
                    loading={loading}
                    onConfirm={handleConfirm}
                    onCancel={() => setConfirm(false)}
                />
            </Example>

            <Example
                title="ConfirmDialog informativo"
                note="hideCancel deixa um botão só, que recebe o foco ao abrir. Esc, backdrop e × continuam fechando pelo onCancel."
                code={`<ConfirmDialog
    open={notice}
    hideCancel
    title="Não é possível excluir"
    description="Este medicamento está em uso por uma vacinação. Remova a vacinação antes."
    confirmLabel="Entendi"
    onConfirm={() => setNotice(false)}
    onCancel={() => setNotice(false)}
/>`}
            >
                <div className="gallery-row">
                    <Button variant="secondary" onClick={() => setNotice(true)}>
                        Excluir medicamento em uso
                    </Button>
                </div>
                <ConfirmDialog
                    open={notice}
                    hideCancel
                    title="Não é possível excluir"
                    description="Este medicamento está em uso por uma vacinação. Remova a vacinação antes."
                    confirmLabel="Entendi"
                    onConfirm={() => setNotice(false)}
                    onCancel={() => setNotice(false)}
                />
            </Example>

            <Example
                title="Foco preso, com camadas dentro"
                note="Tab e Shift+Tab circulam só dentro do modal — inclusive pelo painel do Popover, que mora num portal. Um modal aberto de dentro prende o foco até fechar e devolve ao botão que o abriu."
                code={`<Modal
    open={open}
    onClose={() => setOpen(false)}
    title="Filtros"
    footer={<Button onClick={() => setOpen(false)}>Aplicar</Button>}
>
    <div className="gallery-row">
        <Popover trigger={<Button variant="secondary">Período</Button>}>
            <Input aria-label="De" placeholder="De" />
            <Input aria-label="Até" placeholder="Até" />
        </Popover>
        <DropdownMenu
            trigger={<Button variant="secondary">Ordenar</Button>}
            items={[
                { type: "item", id: "recent", label: "Mais recentes", onSelect: () => {} },
                { type: "item", id: "oldest", label: "Mais antigos", onSelect: () => {} },
            ]}
        />
        <Button variant="ghost" onClick={() => setNested(true)}>
            Salvar filtro
        </Button>
    </div>
    <Modal open={nested} onClose={() => setNested(false)} title="Salvar filtro" size="sm">
        <Input aria-label="Nome do filtro" placeholder="Nome do filtro" />
    </Modal>
</Modal>`}
            >
                <div className="gallery-row">
                    <Button onClick={() => setLayered(true)}>Abrir filtros</Button>
                </div>
                <Modal
                    open={layered}
                    onClose={() => setLayered(false)}
                    title="Filtros"
                    footer={<Button onClick={() => setLayered(false)}>Aplicar</Button>}
                >
                    <div className="gallery-row">
                        <Popover trigger={<Button variant="secondary">Período</Button>}>
                            <Input aria-label="De" placeholder="De" />
                            <Input aria-label="Até" placeholder="Até" />
                        </Popover>
                        <DropdownMenu
                            trigger={<Button variant="secondary">Ordenar</Button>}
                            items={[
                                {
                                    type: "item",
                                    id: "recent",
                                    label: "Mais recentes",
                                    onSelect: () => {},
                                },
                                {
                                    type: "item",
                                    id: "oldest",
                                    label: "Mais antigos",
                                    onSelect: () => {},
                                },
                            ]}
                        />
                        <Button variant="ghost" onClick={() => setNested(true)}>
                            Salvar filtro
                        </Button>
                    </div>
                    <Modal
                        open={nested}
                        onClose={() => setNested(false)}
                        title="Salvar filtro"
                        size="sm"
                    >
                        <Input aria-label="Nome do filtro" placeholder="Nome do filtro" />
                    </Modal>
                </Modal>
            </Example>

            <Example
                title="Toasts"
                note="Agrupados por variant: success · error · warning."
                code={`<Button variant="secondary" onClick={() => toast.success("Operação concluída")}>
    Toast success
</Button>
<Button variant="ghost" onClick={() => toast.error("Erro de conexão")}>
    Toast error
</Button>
<Button variant="ghost" onClick={() => toast.warning("Sessão expirando")}>
    Toast warning
</Button>`}
            >
                <div className="gallery-row">
                    <Button variant="secondary" onClick={() => toast.success("Operação concluída")}>
                        Toast success
                    </Button>
                    <Button variant="ghost" onClick={() => toast.error("Erro de conexão")}>
                        Toast error
                    </Button>
                    <Button variant="ghost" onClick={() => toast.warning("Sessão expirando")}>
                        Toast warning
                    </Button>
                </div>
            </Example>

            <Example
                title="Toast com ícone"
                note='icon é um slot à esquerda (decorativo sem iconLabel). align="center" é opcional — o padrão é texto à esquerda.'
                code={`toast.show({
    icon: <img src="/badge-invict.svg" alt="" />,
    title: "Título Invicto desbloqueado!",
    variant: "success",
    duration: 4000,
    align: "center",
});

toast.show({
    icon: <img src="/badge-invict.svg" alt="" />,
    iconLabel: "Medalha de ouro",
    title: "Sequência de 10 vitórias",
    description: "Você venceu dez partidas seguidas sem perder nenhum set — a medalha fica no seu perfil.",
    variant: "info",
});

toast.warning(
    "Sua sessão expira em cinco minutos — salve o rascunho antes que o formulário seja descartado.",
    { title: "Sessão expirando" },
);`}
            >
                <div className="gallery-row">
                    <Button
                        variant="secondary"
                        onClick={() =>
                            toast.show({
                                icon: <img src="/badge-invict.svg" alt="" />,
                                title: "Título Invicto desbloqueado!",
                                variant: "success",
                                duration: 4000,
                                align: "center",
                            })
                        }
                    >
                        Conquista (centro)
                    </Button>
                    <Button
                        variant="ghost"
                        onClick={() =>
                            toast.show({
                                icon: <img src="/badge-invict.svg" alt="" />,
                                iconLabel: "Medalha de ouro",
                                title: "Sequência de 10 vitórias",
                                description:
                                    "Você venceu dez partidas seguidas sem perder nenhum set — a medalha fica no seu perfil.",
                                variant: "info",
                            })
                        }
                    >
                        Ícone + texto longo
                    </Button>
                    <Button
                        variant="ghost"
                        onClick={() =>
                            toast.warning(
                                "Sua sessão expira em cinco minutos — salve o rascunho antes que o formulário seja descartado.",
                                { title: "Sessão expirando" },
                            )
                        }
                    >
                        Sem ícone + texto longo
                    </Button>
                </div>
            </Example>
        </section>
    );
}
