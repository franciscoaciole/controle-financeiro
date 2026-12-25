import { payBill, unpayBill } from '../services/bills';
import { showToast, getErrorMessage } from '../lib/toast';
import { t } from '../i18n/idioma';

// "Paguei": registra o pagamento (o servidor cria a transação) e oferece
// "Desfazer" no aviso, que apaga a transação e devolve a conta para pendente.
export async function payWithUndo(item, onChange) {
  try {
    const { payment } = await payBill(item.id);
    onChange();
    showToast(t('Conta paga: {nome}.', { nome: item.description }), 'success', {
      duration: 6000,
      action: {
        label: t('Desfazer'),
        onClick: async () => {
          try {
            await unpayBill(item.id, payment.month);
            onChange();
          } catch (error) {
            showToast(getErrorMessage(error, t('Não foi possível desfazer o pagamento.')));
          }
        },
      },
    });
    return true;
  } catch (error) {
    showToast(getErrorMessage(error, t('Não foi possível registrar o pagamento.')));
    return false;
  }
}
