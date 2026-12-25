import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} from '../services/categories';
import CategoryModal from '../components/CategoryModal';
import ConfirmDialog from '../components/ConfirmDialog';
import { CategoriesSkeleton } from '../components/Skeleton';
import { showToast, getErrorMessage } from '../lib/toast';
import { CategoryIcon } from '../lib/categoryIcons';
import { t } from '../i18n/idioma';

function Categories() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [deleting, setDeleting] = useState(null); // categoria aguardando confirmação

  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    let ignore = false;

    async function load() {
      try {
        const data = await getCategories();
        if (!ignore) setCategories(data);
      } catch (error) {
        console.error('Erro ao carregar categorias.');
        if (!ignore) {
          showToast(getErrorMessage(error, t('Não foi possível carregar as categorias.')));
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    load();
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  function openCreateModal() {
    setEditingCategory(null);
    setModalOpen(true);
  }

  function openEditModal(category) {
    setEditingCategory(category);
    setModalOpen(true);
  }

  async function handleSave(data) {
    try {
      if (editingCategory) {
        await updateCategory(editingCategory.id, data);
      } else {
        await createCategory(data);
      }
      setModalOpen(false);
      showToast(
        editingCategory ? t('Categoria atualizada.') : t('Categoria criada.'),
        'success'
      );
      reload();
    } catch (error) {
      console.error('Erro ao salvar categoria.');
      showToast(getErrorMessage(error, t('Não foi possível salvar a categoria.')));
    }
  }

  async function handleDelete() {
    try {
      await deleteCategory(deleting.id);
      setDeleting(null);
      showToast(t('Categoria excluída.'), 'success');
      reload();
    } catch (error) {
      console.error('Erro ao excluir categoria.');
      showToast(getErrorMessage(error, t('Não foi possível excluir a categoria.')));
    }
  }

  if (loading) {
    return <CategoriesSkeleton />;
  }

  return (
    <div className="w-full max-w-[760px]">
      <div className="flex justify-between items-start mb-8">
        <div>
          <h1 className="font-display text-[22px] font-semibold tracking-tight">
            {t('Categorias')}
          </h1>
          <p className="text-muted text-[12.5px] mt-1">
            {t('Organize suas receitas e despesas')}
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="flex items-center gap-2 bg-accent text-bg px-4 py-2.5 rounded-[10px] text-[12.5px] font-semibold"
        >
          <Plus size={15} />
          {t('Nova categoria')}
        </button>
      </div>

      {categories.length === 0 ? (
        <p className="text-muted text-sm">{t('Nenhuma categoria ainda.')}</p>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="bg-panel border border-panel-border rounded-[18px] backdrop-blur-xl p-4 flex flex-col gap-3"
            >
              <div className="flex justify-between items-start">
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center ${
                    cat.type === 'INCOME'
                      ? 'bg-pos/15 text-pos'
                      : 'bg-neg/15 text-neg'
                  }`}
                >
                  {/* Mesmo ícone da grade de categorias; a cor já diz se é receita ou despesa */}
                  <CategoryIcon name={cat.name} type={cat.type} size={16} aria-hidden="true" />
                </div>

                <div className="flex -mr-2 -mt-2">
                  <button
                    onClick={() => openEditModal(cat)}
                    aria-label={t('Editar {nome}', { nome: cat.name })}
                    className="h-10 w-10 flex items-center justify-center rounded-[10px] text-muted hover:text-text active:bg-panel-strong"
                  >
                    <Pencil size={15} aria-hidden="true" />
                  </button>
                  <button
                    onClick={() => setDeleting(cat)}
                    aria-label={t('Excluir {nome}', { nome: cat.name })}
                    className="h-10 w-10 flex items-center justify-center rounded-[10px] text-muted hover:text-neg active:bg-panel-strong"
                  >
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div>
                <p className="text-[13px] font-medium">{cat.name}</p>
                <p className="text-[10.5px] text-muted mt-0.5">
                  {cat.type === 'INCOME' ? t('Receita') : t('Despesa')}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleting)}
        title={t('Excluir categoria')}
        message={t('A categoria “{nome}” será excluída. Categorias com transações não podem ser excluídas.', { nome: deleting?.name })}
        onConfirm={handleDelete}
        onClose={() => setDeleting(null)}
      />

      <CategoryModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
        category={editingCategory}
        categories={categories}
      />
    </div>
  );
}

export default Categories;