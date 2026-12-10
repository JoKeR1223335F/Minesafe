{{- define "minesafe.labels" -}}
app.kubernetes.io/name: minesafe
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{- define "minesafe.selector" -}}
{{ include "minesafe.labels" .root }}
app.kubernetes.io/component: {{ .name }}
{{- end -}}

{{- define "minesafe.components" -}}
{{- if eq .Values.mode "cloud" -}}
- web
- dashboard
- sync
{{ if .Values.workloads.analytics.enabled -}}
- analytics
{{ end -}}
{{- else if eq .Values.mode "edge" -}}
- web
- edge
{{- else -}}
{{ fail "mode debe ser cloud o edge" }}
{{- end -}}
{{- end -}}

{{- define "minesafe.dsn" -}}
- name: MINESAFE_DATABASE_URL
  valueFrom:
    secretKeyRef:
      name: {{ required "database.secret es obligatorio" .Values.database.secret }}
      key: dsn
{{- end -}}
