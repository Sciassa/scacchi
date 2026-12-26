# Come partire

1. **Copia tutto il contenuto di questa cartella nella radice della repo `scacchi`**, compresa la cartella nascosta `.claude`. Poi fai commit e push.
2. Su GitHub: **Settings, Pages, Source: GitHub Actions**. Con un account gratuito la repo deve essere pubblica.
3. Apri Claude Code sulla repo e, se lavori dal terminale, installa i plugin una volta:
   ```
   claude plugin install frontend-design@claude-plugins-official --scope project
   claude plugin install chrome-devtools-mcp@claude-plugins-official --scope project
   claude plugin install typescript-lsp@claude-plugins-official --scope project
   claude plugin install code-review@claude-plugins-official --scope project
   npm install -g typescript-language-server typescript
   ```
   Se usi Claude Code nel browser, aggiungi i plugin da claude.ai/customize/plugins e apri una nuova sessione. Le skill del progetto si caricano da sole in entrambi i casi.
4. Scrivi a Claude Code:
   > Leggi PROMPT.md e inizia dalla fase 0.
5. A fine fase prova il sito sul tuo monitor e rispondi con quello che cambieresti, oppure "ok, fase successiva".

Puoi cancellare questo file quando hai finito.
