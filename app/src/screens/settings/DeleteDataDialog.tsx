import { useState } from 'react';

import { toApiError } from '@/api/errors';
import { Button } from '@/components/Button';
import { Dialog } from '@/components/Dialog';
import { showToast } from '@/components/Toast';
import { errorMessage, useT } from '@/i18n';
import { deleteMyDataEverywhere } from '@/privacy/deleteMyData';

export interface DeleteDataDialogProps {
  visible: boolean;
  onDismiss: () => void;
  /** The server and the device are cleared; the caller returns the app to first launch. */
  onDeleted: () => void;
}

/**
 * Tap 2 of "Radera mina data" (FR-111, docs/design/17): says what goes, then "Radera allt".
 * Offline or on any error nothing is deleted and the dialog stays open with a snackbar.
 */
export function DeleteDataDialog({ visible, onDismiss, onDeleted }: DeleteDataDialogProps) {
  const t = useT();
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try {
      await deleteMyDataEverywhere();
      onDeleted();
    } catch (err) {
      showToast(errorMessage(t, toApiError(err).code), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      visible={visible}
      title={t('settings.deleteTitle')}
      body={t('settings.deleteBody')}
      onDismiss={busy ? () => undefined : onDismiss}
      dismissLabel={t('common.close')}
      actions={
        <>
          <Button
            variant="secondary"
            label={t('common.cancel')}
            onPress={onDismiss}
            disabled={busy}
          />
          <Button
            variant="danger"
            label={t('settings.deleteConfirm')}
            loading={busy}
            onPress={() => void confirm()}
          />
        </>
      }
    />
  );
}
