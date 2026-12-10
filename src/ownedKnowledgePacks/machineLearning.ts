import type { PythonKnowledgeEntry } from "../ownedTutorKnowledge.ts";

export const PACK_ID = "machineLearning";
export const PACK_TITLE = "Machine Learning Fundamentals";
export const KNOWLEDGE_PACK: PythonKnowledgeEntry[] = [
  {
    "category": "Machine Learning Fundamentals",
    "title": "Supervised and unsupervised learning",
    "keywords": [
      "supervised learning",
      "unsupervised learning",
      "labels",
      "training data",
      "machine learning"
    ],
    "definition": "Supervised learning trains a model from examples with target labels; unsupervised learning looks for structure in data without target labels.",
    "purpose": "The distinction helps select a learning setup based on available data and the desired task.",
    "problem": "Some tasks have known correct outputs while others require discovering clusters or representations.",
    "mechanism": "Supervised objectives compare predictions with labels; unsupervised objectives measure structure such as clustering or reconstruction.",
    "syntax": "# Supervised: features -> label\n# Unsupervised: features -> discovered structure",
    "example": "Email messages labelled spam/not-spam support supervised classification; grouping unlabeled documents by similarity is unsupervised clustering.",
    "expectedOutput": "Classification uses labels; clustering searches for groups without them.",
    "applications": "Build classifiers, regressors, clustering, anomaly detection, and representation learning.",
    "commonMistakes": "Using evaluation labels during training; confusing clustering with classification; ignoring data leakage.",
    "related": "Classification, regression, clustering, train/test split, evaluation.",
    "advanced": "Semi-supervised and self-supervised learning use different sources of supervision and should be distinguished from purely unsupervised learning.",
    "codeLanguage": "python"
  },
  {
    "category": "Machine Learning Fundamentals",
    "title": "Training, validation, and test splits",
    "keywords": [
      "train validation test split",
      "held out data",
      "data leakage",
      "model evaluation"
    ],
    "definition": "A dataset split separates examples used to fit a model, tune decisions, and estimate final generalization.",
    "purpose": "It helps measure whether a model works on unseen data rather than memorizing training examples.",
    "problem": "Evaluating only on training data produces overly optimistic estimates.",
    "mechanism": "Train fits parameters; validation supports model selection; test data is held out until final evaluation.",
    "syntax": "X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=7)",
    "example": "Split examples before fitting preprocessing that learns dataset statistics, and keep related samples in the same split when leakage is possible.",
    "expectedOutput": "Unseen test data gives a more honest estimate of generalization.",
    "applications": "Evaluate classifiers, language models, and recommendation systems.",
    "commonMistakes": "Tuning on the test set; splitting near-duplicate samples across sets; fitting normalization before splitting.",
    "related": "Cross-validation, stratification, group split, time split.",
    "advanced": "For temporal or grouped data, random splitting may leak future or related information; choose a split matching deployment conditions.",
    "codeLanguage": "python"
  },
  {
    "category": "Machine Learning Fundamentals",
    "title": "Overfitting and underfitting",
    "keywords": [
      "overfitting",
      "underfitting",
      "generalization",
      "bias variance",
      "model capacity"
    ],
    "definition": "Overfitting occurs when a model fits training data too closely and performs poorly on unseen data; underfitting occurs when it fails to capture important patterns even in training data.",
    "purpose": "The concepts diagnose whether model complexity and training are appropriate.",
    "problem": "A model can memorize noise or be too simple to represent the task.",
    "mechanism": "Compare training and validation performance; use regularization, better features, more data, or a different model as evidence suggests.",
    "syntax": "Training loss low + validation loss high often signals overfitting.",
    "example": "A high-capacity model may achieve near-zero training error but make many validation errors on new examples.",
    "expectedOutput": "The model memorized training patterns that did not generalize.",
    "applications": "Tune classifiers, neural networks, regression, and language models.",
    "commonMistakes": "Assuming a larger model always performs better; diagnosing from one metric only; tuning against the test set.",
    "related": "Regularization, learning curves, bias-variance tradeoff, early stopping.",
    "advanced": "Bias-variance is a conceptual decomposition under assumptions; practical generalization also depends on distribution shift and data quality.",
    "codeLanguage": "python"
  },
  {
    "category": "Machine Learning Fundamentals",
    "title": "Classification metrics: precision and recall",
    "keywords": [
      "precision",
      "recall",
      "f1 score",
      "confusion matrix",
      "classification metrics"
    ],
    "definition": "Precision is the fraction of predicted positives that are correct; recall is the fraction of actual positives found by the model.",
    "purpose": "These metrics describe different error trade-offs in classification.",
    "problem": "Accuracy can hide poor performance when classes are imbalanced or error costs differ.",
    "mechanism": "Precision = TP/(TP+FP); recall = TP/(TP+FN); F1 is their harmonic mean.",
    "syntax": "precision = tp / (tp + fp)\nrecall = tp / (tp + fn)",
    "example": "If TP=8, FP=2, and FN=4, precision is 0.8 and recall is about 0.667.",
    "expectedOutput": "Precision = 0.8; recall = 0.667.",
    "applications": "Evaluate spam filters, fraud detection, retrieval, and intent classification.",
    "commonMistakes": "Comparing metrics without considering threshold; dividing by zero without handling; using accuracy alone on imbalanced data.",
    "related": "Confusion matrix, F1, ROC, PR curve, class imbalance.",
    "advanced": "Choose metrics based on the cost of false positives and false negatives; PR curves are often useful for rare positive classes.",
    "codeLanguage": "python"
  },
  {
    "category": "Machine Learning Fundamentals",
    "title": "Embeddings and vector similarity",
    "keywords": [
      "embedding",
      "vector representation",
      "cosine similarity",
      "semantic search",
      "machine learning"
    ],
    "definition": "An embedding maps an item such as text or an image into a numeric vector intended to capture useful relationships.",
    "purpose": "Embeddings support similarity search, clustering, retrieval, and recommendation.",
    "problem": "Exact keyword matching misses related wording and semantic similarity.",
    "mechanism": "Compare vectors with measures such as cosine similarity or dot product after an embedding model transforms the input.",
    "syntax": "cosine_similarity(a, b) = dot(a, b) / (norm(a) * norm(b))",
    "example": "Two text vectors can be compared to rank passages by semantic closeness, provided the embedding model was trained for that use.",
    "expectedOutput": "Higher cosine similarity indicates a smaller angle between nonzero vectors.",
    "applications": "Build semantic search, recommendations, clustering, and retrieval-augmented systems.",
    "commonMistakes": "Assuming embeddings are guaranteed truth; comparing vectors from different models; forgetting normalization or zero-vector handling.",
    "related": "Tokenization, vector indexes, retrieval, cosine similarity.",
    "advanced": "Embedding quality depends on training data and objective; semantic similarity does not guarantee factual relevance.",
    "codeLanguage": "python"
  },
  {
    "category": "Machine Learning Fundamentals",
    "title": "Naive Bayes classification",
    "keywords": [
      "naive bayes",
      "bayes theorem",
      "text classification",
      "conditional probability"
    ],
    "definition": "Naive Bayes is a family of probabilistic classifiers that applies Bayes’ theorem with a conditional-independence assumption between features.",
    "purpose": "It is fast, interpretable, and effective for some text-classification tasks.",
    "problem": "Large sparse text features can be classified without training a large neural network.",
    "mechanism": "The model estimates class priors and feature likelihoods, then combines evidence to calculate class scores.",
    "syntax": "P(class | features) is proportional to P(class) times the feature likelihoods.",
    "example": "A text classifier can learn which tokens are more common in each intent class and choose the class with the highest posterior score.",
    "expectedOutput": "Prediction compares class probabilities or log-scores.",
    "applications": "Classify intents, spam, topics, and document categories.",
    "commonMistakes": "Treating the independence assumption as literally true; evaluating only on training examples; ignoring class imbalance.",
    "related": "Complement Naive Bayes, TF-IDF, feature hashing, calibration.",
    "advanced": "Complement Naive Bayes estimates weights from the complement of each class and can work well with imbalanced sparse text data.",
    "codeLanguage": "python"
  },
  {
    "category": "Machine Learning Fundamentals",
    "title": "Tokenization and byte-pair encoding",
    "keywords": [
      "tokenization",
      "bpe",
      "byte pair encoding",
      "subword",
      "language model"
    ],
    "definition": "Tokenization converts text into discrete units; byte-pair encoding learns frequent adjacent-token merges to create subword units.",
    "purpose": "Language models operate on token sequences rather than raw character strings.",
    "problem": "Word-only vocabularies struggle with rare names, code identifiers, and unseen spellings.",
    "mechanism": "BPE begins with a base alphabet and repeatedly merges frequent adjacent pairs in training text.",
    "syntax": "bytes -> base tokens -> learned pair merges -> token ids",
    "example": "A frequent sequence such as \"ing\" may become one token after merges are learned from the training corpus.",
    "expectedOutput": "Common byte sequences can be represented with fewer tokens.",
    "applications": "Prepare text corpora, train language models, and encode programming examples.",
    "commonMistakes": "Learning tokenizer merges from evaluation data; assuming token IDs carry meaning by themselves; mishandling Unicode byte boundaries.",
    "related": "Vocabulary, embeddings, sequence length, corpus leakage.",
    "advanced": "A byte-level tokenizer can represent arbitrary UTF-8 text through bytes, but does not guarantee that the model understands it.",
    "codeLanguage": "python"
  },
  {
    "category": "Machine Learning Fundamentals",
    "title": "Language model next-token prediction",
    "keywords": [
      "language model",
      "next token prediction",
      "autoregressive",
      "cross entropy",
      "causal model"
    ],
    "definition": "An autoregressive language model predicts the next token from the preceding token sequence.",
    "purpose": "This objective allows a model to learn statistical patterns in language and generate sequences one token at a time.",
    "problem": "Generating coherent text requires learning how context relates to likely next tokens.",
    "mechanism": "The model produces logits over the vocabulary; softmax converts them to probabilities and training minimizes next-token cross-entropy.",
    "syntax": "P(token_t | token_1, ..., token_(t-1))",
    "example": "Given \"for number in\", a trained code model learns to assign probability to plausible next tokens such as an identifier and the keyword in.",
    "expectedOutput": "The model predicts a distribution for the next token at each step.",
    "applications": "Train text generators, code assistants, and sequence models.",
    "commonMistakes": "Assuming next-token accuracy guarantees factual correctness; training on evaluation data; ignoring context length and compute cost.",
    "related": "Tokenization, transformers, cross entropy, sampling, perplexity.",
    "advanced": "Low perplexity measures predictive fit under a tokenization and dataset; it does not directly measure factuality or helpfulness.",
    "codeLanguage": "python"
  },
  {
    "category": "Machine Learning Fundamentals",
    "title": "Neural network layers and parameters",
    "keywords": [
      "neural network",
      "weights",
      "bias",
      "layer",
      "activation",
      "gradient"
    ],
    "definition": "A neural network is a parameterized function built from layers of weighted transformations and nonlinear activations.",
    "purpose": "It can learn complex mappings by adjusting parameters to reduce a training objective.",
    "problem": "Handwritten rules do not scale to every pattern in high-dimensional data.",
    "mechanism": "Each layer transforms activations with weights and biases; nonlinear functions let stacked layers represent richer functions.",
    "syntax": "h = activation(W @ x + b)",
    "example": "A dense layer multiplies an input vector by a weight matrix, adds a bias, and applies an activation function.",
    "expectedOutput": "The output activations depend on learned weights and biases.",
    "applications": "Build classifiers, regressors, vision models, and language models.",
    "commonMistakes": "Assuming more layers automatically improve quality; ignoring initialization and normalization; training on poorly scaled data.",
    "related": "Backpropagation, gradient descent, activation functions, embeddings.",
    "advanced": "Parameter count affects capacity and memory, but data quality, optimization, architecture, and regularization also determine performance.",
    "codeLanguage": "python"
  },
  {
    "category": "Machine Learning Fundamentals",
    "title": "Gradient descent and learning rate",
    "keywords": [
      "gradient descent",
      "learning rate",
      "optimizer",
      "loss function",
      "parameter update"
    ],
    "definition": "Gradient descent updates model parameters in the direction that reduces a differentiable loss, using the gradient as a local direction signal.",
    "purpose": "It provides a general method for fitting many machine-learning models.",
    "problem": "Model parameters must be adjusted systematically to improve predictions on training examples.",
    "mechanism": "Compute gradients of the loss, then update parameters by subtracting learning_rate times each gradient.",
    "syntax": "parameter = parameter - learning_rate * gradient",
    "example": "If a weight is 2.0, gradient is 0.5, and learning rate is 0.1, the updated weight is 1.95.",
    "expectedOutput": "2.0 - 0.1 * 0.5 = 1.95",
    "applications": "Train linear models, neural networks, and other differentiable systems.",
    "commonMistakes": "Using a learning rate that is too high or low; confusing gradient sign; failing to shuffle or batch examples appropriately.",
    "related": "Backpropagation, optimizers, loss, batch size, learning curves.",
    "advanced": "Adam adapts step sizes using moving estimates of gradients and squared gradients; it remains sensitive to hyperparameters.",
    "codeLanguage": "python"
  },
  {
    "category": "Machine Learning Fundamentals",
    "title": "Trainable versus held-out evaluation data",
    "keywords": [
      "held out evaluation",
      "topic leakage",
      "data leakage",
      "generalization testing"
    ],
    "definition": "Held-out evaluation uses examples and preferably topics or sources that were not used to fit model parameters or select the final approach.",
    "purpose": "It measures generalization more honestly than reusing training examples.",
    "problem": "Near-duplicate examples can make a model appear stronger than it is.",
    "mechanism": "Split by group, topic, user, or time when related records could leak across partitions; freeze the test set until final evaluation.",
    "syntax": "Group related examples before train/test splitting.",
    "example": "Keep all paraphrases from one lesson topic in the same split rather than distributing them across train and test.",
    "expectedOutput": "Topic-level separation reduces memorization leakage.",
    "applications": "Evaluate tutoring corpora, code datasets, intent models, and search systems.",
    "commonMistakes": "Randomly splitting paraphrases from the same lesson; repeatedly tuning against the final test set; reporting a small sample as broad proof.",
    "related": "Cross-validation, grouped splits, data provenance, benchmark design.",
    "advanced": "Robust evaluations should also include adversarial, out-of-domain, and human-reviewed cases with confidence intervals.",
    "codeLanguage": "python"
  }
];
