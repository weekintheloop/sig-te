/**
 * @file FormBuilder.gs
 * @description Client-side JavaScript for dynamically building forms based on backend configuration.
 * This code is intended to be included in the main HTML file.
 */

const FormBuilder = {
  /**
   * Builds and renders a form inside a specified container.
   * @param {string} containerId The ID of the HTML element where the form will be rendered.
   * @param {string} formName The name of the form to build (e.g., 'aluno', 'rota').
   */
  build: function(containerId, formName) {
    const container = document.getElementById(containerId);
    if (!container) {
      console.error(`[FormBuilder] Container with ID '${containerId}' not found.`);
      return;
    }

    container.innerHTML = ''; // Clear previous content
    UIManager.showLoading(`Carregando formulário de ${formName}...`);

    google.script.run
      .withSuccessHandler(response => {
        UIManager.hideLoading();
        if (response.success) {
          this.render(container, response.config);
        } else {
          container.innerHTML = `<p style="color: red;">Erro ao carregar formulário: ${response.message}</p>`;
          console.error(`[FormBuilder] Failed to get form configuration: ${response.message}`);
        }
      })
      .withFailureHandler(error => {
        UIManager.hideLoading();
        container.innerHTML = `<p style="color: red;">Erro fatal: ${error.message}</p>`;
        console.error(`[FormBuilder] Fatal error calling backend: ${error.message}`);
      })
      .FormInitializationService.getFormConfiguration(formName);
  },

  /**
   * Renders the form elements based on the provided configuration.
   * @param {HTMLElement} container The container element to render the form in.
   * @param {object} config The form configuration object from the backend.
   */
  render: function(container, config) {
    container.innerHTML = ''; // Clear loading state

    const form = document.createElement('form');
    form.id = `form-${config.entity.toLowerCase()}`;

    const title = document.createElement('h3');
    title.textContent = config.title;
    form.appendChild(title);

    const formGrid = document.createElement('div');
    formGrid.className = 'form-grid'; // Assuming a CSS class for layout

    for (const fieldName in config.schema) {
      const field = config.schema[fieldName];
      const formGroup = document.createElement('div');
      formGroup.className = 'form-group';

      const label = document.createElement('label');
      label.htmlFor = fieldName;
      label.textContent = field.label;
      if (field.required) {
        label.textContent += ' *';
      }
      formGroup.appendChild(label);

      let inputElement;

      // Handle special case for textarea based on field name
      if (fieldName.toLowerCase().includes('endereco')) {
        field.type = 'textarea';
      }

      switch (field.type) {
        case 'select':
          inputElement = document.createElement('select');
          // Infer dropdown type from field name for DropdownManager
          const typeMatch = fieldName.match(/ID_(\w+)/i) || fieldName.match(/Nome_(\w+)/i);
          if (typeMatch && typeMatch[1]) {
              let type = typeMatch[1].toLowerCase();
              // Remap plural/singular variations
              if (type.endsWith('s')) type = type.slice(0, -1);
              if (type === 'onibu') type = 'onibus'; // Correction for 'onibus'
              inputElement.dataset.type = type;
          }
          // Populate options (this part will be handled by DropdownManager)
          inputElement.appendChild(new Option(`Selecione ${field.label}...`, ''));
          break;

        case 'textarea':
          inputElement = document.createElement('textarea');
          inputElement.rows = 3;
          break;

        case 'boolean':
          inputElement = document.createElement('input');
          inputElement.type = 'checkbox';
          inputElement.checked = field.defaultValue || false;
          formGroup.classList.add('form-group-checkbox'); // Add class for styling
          break;

        case 'date':
        case 'time':
        case 'number':
          inputElement = document.createElement('input');
          inputElement.type = field.type;
          break;

        case 'cpf':
          inputElement = document.createElement('input');
          inputElement.type = 'text';
          inputElement.placeholder = '000.000.000-00';
          break;

        case 'phone':
          inputElement = document.createElement('input');
          inputElement.type = 'tel';
          inputElement.placeholder = '(00) 00000-0000';
          break;

        default: // Handles 'string' and any other type
          inputElement = document.createElement('input');
          inputElement.type = 'text';
          break;
      }

      inputElement.id = fieldName;
      inputElement.name = fieldName;
      if (field.required) {
        inputElement.required = true;
      }
      if (field.defaultValue) {
        inputElement.value = field.defaultValue;
      }

      formGroup.appendChild(inputElement);
      formGrid.appendChild(formGroup);
    }

    form.appendChild(formGrid);

    const submitButton = document.createElement('button');
    submitButton.type = 'submit';
    submitButton.className = 'btn btn-primary';
    submitButton.textContent = 'Salvar';
    form.appendChild(submitButton);

    container.appendChild(form);

    // Initialize real-time validation for the newly created form
    if (typeof UXValidationService !== 'undefined' && typeof SIGTEValidationRules !== 'undefined') {
      const entityName = config.entity.toLowerCase();
      if (SIGTEValidationRules[entityName]) {
        UXValidationService.initRealTimeValidation(form.id, SIGTEValidationRules[entityName]);
      }
    }
  }
};
